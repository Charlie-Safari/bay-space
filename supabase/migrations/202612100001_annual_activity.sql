begin;

-- Wallet snapshots are private. Original content and participation records remain
-- intact; publication year separates the annual Bay Space activity tables.
create table if not exists public.member_year_archives (
  member_id uuid not null references public.members(id) on delete cascade,
  year integer not null check (year >= 2026),
  wallet jsonb not null,
  archived_at timestamptz not null default now(),
  primary key (member_id, year)
);
alter table public.member_year_archives enable row level security;
revoke all on public.member_year_archives from anon, authenticated;
grant select, insert on public.member_year_archives to service_role;
create policy "service reads annual archives" on public.member_year_archives
  for select to service_role using (true);
create policy "service stores annual archives" on public.member_year_archives
  for insert to service_role with check (true);

create or replace function public.archive_member_activity_year()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_year integer := extract(year from now() at time zone 'America/Los_Angeles');
  v_previous integer;
  v_links jsonb;
begin
  if TG_OP = 'INSERT' then
    new.links := coalesce(new.links, '{}'::jsonb) || jsonb_build_object('_activityYear', v_year);
    return new;
  end if;
  v_previous := coalesce((old.links ->> '_activityYear')::integer, 2026);
  if v_previous >= v_year then return new; end if;

  insert into public.member_year_archives(member_id, year, wallet)
    values(old.id, v_previous, jsonb_build_object(
      'lifetime_points', old.lifetime_points, 'available_points', old.available_points,
      'bayo_coins', old.bayo_coins, 'links', jsonb_build_object(
        '_bayoTokens', coalesce(old.links -> '_bayoTokens', '0'::jsonb),
        '_lifetimeBayoTokens', coalesce(old.links -> '_lifetimeBayoTokens', '0'::jsonb),
        '_stats', coalesce(old.links -> '_stats', '{}'::jsonb))))
    on conflict (member_id, year) do nothing;

  -- Preserve any reward delta from the triggering update, including background
  -- poll settlement. Never carry a prior year's spendable balance forward.
  new.lifetime_points := greatest(0, coalesce(new.lifetime_points, 0) - coalesce(old.lifetime_points, 0));
  new.available_points := greatest(0, coalesce(new.available_points, 0) - coalesce(old.available_points, 0));
  new.bayo_coins := greatest(0, coalesce(new.bayo_coins, 0) - coalesce(old.bayo_coins, 0));
  v_links := coalesce(new.links, '{}'::jsonb) || jsonb_build_object(
    '_activityYear', v_year,
    '_bayoTokens', greatest(0, coalesce((new.links ->> '_bayoTokens')::bigint, 0) - coalesce((old.links ->> '_bayoTokens')::bigint, 0)),
    '_lifetimeBayoTokens', greatest(0, coalesce((new.links ->> '_lifetimeBayoTokens')::bigint, 0) - coalesce((old.links ->> '_lifetimeBayoTokens')::bigint, 0)),
    '_stats', jsonb_build_object('profileVisits', greatest(0,
      coalesce((new.links #>> '{_stats,profileVisits}')::bigint, 0) - coalesce((old.links #>> '{_stats,profileVisits}')::bigint, 0))));
  -- Stop passive printers from back-paying the previous year after reset.
  if v_links ? '_moneyPrinter' then
    v_links := jsonb_set(v_links, '{_moneyPrinter}', jsonb_build_object(
      'activeIAt', floor(extract(epoch from now()) * 1000),
      'passiveIIAt', floor(extract(epoch from now()) * 1000),
      'passiveIIIAt', floor(extract(epoch from now()) * 1000)));
  end if;
  new.links := v_links;
  -- rank, crypti_rank, gate_keys, cards, stamps, titles, ownership, roles and all
  -- _cryptiStats / Crypti history are intentionally preserved.
  return new;
end;
$$;
drop trigger if exists member_activity_year on public.members;
create trigger member_activity_year before insert or update on public.members
  for each row execute function public.archive_member_activity_year();

create or replace function public.ensure_member_activity_year(p_member_number integer)
returns setof public.members language plpgsql security definer set search_path = public as $$
begin
  return query update public.members set updated_at = now()
    where member_number = p_member_number and deleted_at is null
    returning *;
end;
$$;
create or replace function public.rollover_bay_activity_year()
returns void language sql security definer set search_path = public as $$
  update public.members set updated_at = now()
  where deleted_at is null and coalesce((links ->> '_activityYear')::integer, 2026)
    < extract(year from now() at time zone 'America/Los_Angeles');
$$;
revoke all on function public.archive_member_activity_year() from public, anon, authenticated;
revoke all on function public.ensure_member_activity_year(integer) from public, anon, authenticated;
revoke all on function public.rollover_bay_activity_year() from public, anon, authenticated;
grant execute on function public.ensure_member_activity_year(integer), public.rollover_bay_activity_year() to service_role;

-- UTC schedule is deliberately frequent: the function uses Pacific year and is
-- idempotent. Requires pg_cron, already used by weekly quiz rollover.
select cron.schedule('bay-space-annual-activity', '* * * * *',
  'select public.rollover_bay_activity_year();');
commit;
