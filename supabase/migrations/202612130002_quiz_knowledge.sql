begin;

alter table public.weekly_quizzes add column if not exists bonus_question jsonb
  check (jsonb_typeof(bonus_question) = 'object');
-- Older installations may still have the original 50-point-only constraint.
-- Upgrade that constraint only when the Poster III multiplier is missing.
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid = 'public.weekly_quiz_attempts'::regclass
                and conname = 'weekly_quiz_attempts_points_per_answer_check') then
    alter table public.weekly_quiz_attempts drop constraint if exists weekly_quiz_attempts_check,
      add constraint weekly_quiz_attempts_points_per_answer_check
      check (points_awarded in (correct_count * 50, correct_count * 100));
  end if;
end;
$$;
alter table public.weekly_quiz_attempts add column if not exists knowledge_score integer
  constraint weekly_quiz_knowledge_score_check check (knowledge_score between correct_count and least(correct_count + 1, 36));

-- Take a snapshot of quiz access when the quiz opens. Later promotions cannot
-- turn locked weeks into missed quizzes. A first submission during a partial
-- week is also included, even if that member joined or unlocked midweek.
create table if not exists public.weekly_quiz_eligibility (
  member_id uuid not null references public.members(id) on delete cascade,
  quiz_id uuid not null references public.weekly_quizzes(id) on delete cascade,
  primary key (member_id, quiz_id)
);
alter table public.weekly_quiz_eligibility enable row level security;
revoke all on public.weekly_quiz_eligibility from public, anon, authenticated;
grant select on public.weekly_quiz_eligibility to service_role;

-- No historical rank log exists. Keep every actual result. Backfill absences
-- only from known participation/admin access and the currently open quiz.
-- Remember snapshot status even for a week with no eligible members.
alter table public.weekly_quizzes add column if not exists eligibility_recorded boolean not null default false;
with first_play as (
  select a.member_id, min(q.week_start) as first_week
  from public.weekly_quiz_attempts a join public.weekly_quizzes q on q.id = a.quiz_id
  where exists (select 1 from jsonb_array_elements(q.questions) item where item <> 'null'::jsonb)
  group by a.member_id
)
insert into public.weekly_quiz_eligibility (member_id, quiz_id)
select m.id, q.id from public.members m
join public.weekly_quizzes q on q.created_at >= m.created_at
left join first_play f on f.member_id = m.id
where not q.eligibility_recorded and m.deleted_at is null
  and exists (select 1 from jsonb_array_elements(q.questions) item where item <> 'null'::jsonb)
  and ((m.rank in ('poster', 'reader-ii', 'poster-ii', 'poster-iii', 'graduation')
        and (q.week_start >= f.first_week or q.week_start = public.quiz_active_week()))
    or exists (select 1 from public.member_roles r where r.member_id = m.id
        and lower(r.role) = 'admin' and r.created_at <= q.created_at))
on conflict do nothing;
update public.weekly_quizzes set eligibility_recorded = true where not eligibility_recorded;

-- Only the server can read a member's checklist. No draft content, answers or
-- other members' results are included. The primary key permits one attempt.
create or replace function public.weekly_quiz_history(p_member_number integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'week', q.week_start, 'score', coalesce(a.knowledge_score, a.correct_count)
  ) order by q.week_start), '[]'::jsonb)
  from public.members m
  join public.weekly_quizzes q on q.week_start <= public.quiz_active_week()
  left join public.weekly_quiz_eligibility e on e.member_id = m.id and e.quiz_id = q.id
  left join public.weekly_quiz_attempts a on a.member_id = m.id and a.quiz_id = q.id
  where m.member_number = p_member_number and m.deleted_at is null
    and (e.quiz_id is not null or a.quiz_id is not null)
    and exists (select 1 from jsonb_array_elements(q.questions) item where item <> 'null'::jsonb)
$$;
revoke all on function public.weekly_quiz_history(integer) from public, anon, authenticated;
grant execute on function public.weekly_quiz_history(integer) to service_role;

create or replace function public.publish_due_weekly_quiz()
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_week date := public.quiz_active_week();
  v_draft public.weekly_quiz_drafts%rowtype;
  v_id uuid;
  v_questions jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('bay-space-weekly-quiz'), v_week - date '2000-01-01');
  select id into v_id from public.weekly_quizzes where week_start = v_week;
  if v_id is not null then return v_id; end if;
  select * into v_draft from public.weekly_quiz_drafts where week_start = v_week for update;
  if not found or jsonb_array_length(v_draft.questions) = 0 then return null; end if;
  select jsonb_agg(value - 'id' - 'authorMember' order by ordinality) into v_questions
    from jsonb_array_elements(v_draft.questions) with ordinality;
  while jsonb_array_length(v_questions) < 36 loop
    v_questions := v_questions || 'null'::jsonb;
  end loop;
  if v_draft.last_editor_member_id is null then
    select id into v_draft.last_editor_member_id from public.members where deleted_at is null order by created_at limit 1;
  end if;
  if v_draft.last_editor_member_id is null then raise exception 'A member account is required before the first weekly quiz can post'; end if;
  insert into public.weekly_quizzes(author_member_id, week_start, title, questions, bonus_question, eligibility_recorded)
    values(v_draft.last_editor_member_id, v_week, 'Weekly Current Events Quiz', v_questions,
      v_draft.bonus_question - 'id' - 'authorMember', true)
    returning id into v_id;
  insert into public.weekly_quiz_eligibility(member_id, quiz_id)
    select m.id, v_id from public.members m
    where m.deleted_at is null and m.created_at <= now()
      and (m.rank in ('poster', 'reader-ii', 'poster-ii', 'poster-iii', 'graduation')
        or exists (select 1 from public.member_roles r where r.member_id = m.id and lower(r.role) = 'admin'));
  delete from public.weekly_quiz_drafts where week_start = v_week;
  insert into public.weekly_quiz_drafts(week_start) values(v_week + 7) on conflict do nothing;
  return v_id;
end;
$$;

-- Validate answers and record both scores in the same locked transaction.
-- Optional answer 37 can recover one knowledge mark, never wallet currency.
create or replace function public.submit_weekly_quiz(p_member_number integer, p_quiz_id uuid, p_answers jsonb, p_expected jsonb, p_award jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_member public.members%rowtype;
  v_quiz public.weekly_quizzes%rowtype;
  v_correct integer := 0;
  v_score integer;
  v_answer integer;
  v_points integer;
  v_bonus bigint;
  v_index integer;
begin
  select * into v_quiz from public.weekly_quizzes where id = p_quiz_id;
  if not found or v_quiz.week_start <> public.quiz_active_week() then raise exception 'This weekly quiz has closed'; end if;
  if not exists (select 1 from jsonb_array_elements(v_quiz.questions) item where item <> 'null'::jsonb)
    then raise exception 'No quiz this week'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array'
    or jsonb_array_length(p_answers) not between 36 and (case when v_quiz.bonus_question is null then 36 else 37 end)
    then raise exception 'Answer all 36 questions'; end if;
  for v_index in 0..35 loop
    if v_quiz.questions -> v_index = 'null'::jsonb then
      if p_answers -> v_index <> '-1'::jsonb then raise exception 'Invalid blank slot'; end if;
      v_correct := v_correct + 1;
    else
      if jsonb_typeof(p_answers -> v_index) <> 'number' or coalesce(p_answers ->> v_index, '') !~ '^[0-3]$' then raise exception 'Invalid answer'; end if;
      v_answer := (p_answers ->> v_index)::integer;
      if v_answer >= jsonb_array_length(v_quiz.questions -> v_index -> 'options') then raise exception 'Invalid answer'; end if;
      if v_answer = (v_quiz.questions -> v_index ->> 'correctIndex')::integer then v_correct := v_correct + 1; end if;
    end if;
  end loop;
  v_score := v_correct;
  if jsonb_array_length(p_answers) = 37 then
    if jsonb_typeof(p_answers -> 36) <> 'number' or coalesce(p_answers ->> 36, '') !~ '^(-1|[0-3])$'
      then raise exception 'Invalid bonus answer'; end if;
    v_answer := (p_answers ->> 36)::integer;
    if v_answer >= jsonb_array_length(v_quiz.bonus_question -> 'options') then raise exception 'Invalid bonus answer'; end if;
    if v_answer = (v_quiz.bonus_question ->> 'correctIndex')::integer then v_score := least(36, v_correct + 1); end if;
  end if;
  select * into v_member from public.members where member_number = p_member_number and deleted_at is null for update;
  if not found then raise exception 'Member not found'; end if;
  if v_member.rank not in ('poster', 'reader-ii', 'poster-ii', 'poster-iii', 'graduation')
    and not exists (select 1 from public.member_roles r where r.member_id = v_member.id and lower(r.role) = 'admin')
    then raise exception 'The weekly quiz unlocks at Poster I'; end if;
  if exists (select 1 from public.weekly_quiz_attempts where quiz_id = p_quiz_id and member_id = v_member.id) then
    return jsonb_build_object('claimed', false, 'points', 0, 'promotionBonus', 0);
  end if;
  if jsonb_build_object('available_points', v_member.available_points, 'lifetime_points', v_member.lifetime_points,
    'rank', v_member.rank, 'crypti_rank', v_member.crypti_rank, 'gate_keys', v_member.gate_keys) is distinct from p_expected then
    return jsonb_build_object('retry', true);
  end if;
  v_points := v_correct * 50 * case when v_member.rank = 'poster-iii' then 2 else 1 end;
  v_bonus := (p_award ->> 'lifetime_points')::bigint - coalesce(v_member.lifetime_points, 0) - v_points;
  if v_bonus is null or v_bonus < 0 or (p_award ->> 'available_points')::bigint is distinct from coalesce(v_member.available_points, 0) + v_points + v_bonus then raise exception 'Invalid reward calculation'; end if;
  insert into public.weekly_quiz_attempts(quiz_id, member_id, member_number, answers, correct_count, knowledge_score, points_awarded, promotion_bonus)
    values(p_quiz_id, v_member.id, v_member.member_number, p_answers, v_correct, v_score, v_points, v_bonus);
  update public.members set available_points = (p_award ->> 'available_points')::bigint, lifetime_points = (p_award ->> 'lifetime_points')::bigint,
    rank = p_award ->> 'rank', crypti_rank = p_award ->> 'crypti_rank', updated_at = now() where id = v_member.id;
  return jsonb_build_object('claimed', true, 'points', v_points, 'promotionBonus', v_bonus);
end;
$$;
revoke all on function public.publish_due_weekly_quiz(), public.submit_weekly_quiz(integer, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.publish_due_weekly_quiz(), public.submit_weekly_quiz(integer, uuid, jsonb, jsonb, jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
