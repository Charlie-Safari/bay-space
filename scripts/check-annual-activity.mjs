// Isolated PostgreSQL tests; never connects to Supabase.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema cron; create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
select set_config('test.current_time','2026-12-31T23:59:59-08:00',false);
create function public.test_now() returns timestamptz language sql as $$select current_setting('test.current_time')::timestamptz$$;
create table members(id uuid primary key default gen_random_uuid(),member_number integer unique,deleted_at timestamptz,
 lifetime_points bigint default 0,available_points bigint default 0,bayo_coins bigint default 0,links jsonb default '{}',
 rank text default 'graduation',crypti_rank text default 'oracle',gate_keys jsonb default '["impossible-badge"]',updated_at timestamptz default now());
create table posts(id integer primary key,body text); insert into posts values(1,'Real history remains');`);
const sql = fs.readFileSync(new URL('../supabase/migrations/202612100001_annual_activity.sql', import.meta.url),'utf8');
await db.exec(sql.replace(/\bnow\(\)/g, 'public.test_now()'));
await db.exec(`insert into members(member_number,lifetime_points,available_points,bayo_coins,links) values
 (33363,800000,100000,500,'{"_bayoTokens":50,"_lifetimeBayoTokens":1350,"_bayoCards":["hero-card"],"_bayoStamps":["oceans"],"_cryptiStats":{"profileVisits":77},"_stats":{"profileVisits":12},"_moneyPrinter":{"passiveIIAt":1}}'),
 (33364,20000,1000,20,'{"_bayoTokens":3}');`);
const row = async n => (await db.query('select * from members where member_number=$1',[n])).rows[0];
assert.equal((await row(33363)).links._activityYear,2026);
await db.exec(`select set_config('test.current_time','2027-01-01T00:00:00-08:00',false); select ensure_member_activity_year(33363);`);
let member = await row(33363);
for (const key of ['lifetime_points','available_points','bayo_coins']) assert.equal(Number(member[key]),0);
assert.equal(member.links._bayoTokens,0); assert.equal(member.links._lifetimeBayoTokens,0);
assert.equal(member.links._stats.profileVisits,0); assert.equal(member.links._cryptiStats.profileVisits,77);
assert.deepEqual(member.links._bayoCards,['hero-card']); assert.deepEqual(member.links._bayoStamps,['oceans']);
assert.equal(member.rank,'graduation'); assert.equal(member.crypti_rank,'oracle'); assert.deepEqual(member.gate_keys,['impossible-badge']);
assert.equal(member.links._activityYear,2027); assert.ok(member.links._moneyPrinter.passiveIIAt > 1);
let archive=(await db.query('select * from member_year_archives where member_id=$1',[member.id])).rows[0];
assert.equal(archive.year,2026); assert.equal(archive.wallet.available_points,100000); assert.equal(archive.wallet.links._bayoTokens,50);
await db.exec(`select ensure_member_activity_year(33363); update members set lifetime_points=lifetime_points+50,available_points=available_points+50 where member_number=33363;
update members set lifetime_points=lifetime_points+100,available_points=available_points+100 where member_number=33364;`);
assert.equal(Number((await row(33363)).available_points),50);
assert.equal(Number((await row(33364)).available_points),100,'Background award survives first new-year update');
assert.equal((await db.query('select * from member_year_archives')).rows.length,2,'One snapshot per member/year');
await db.exec(`select set_config('test.current_time','2028-01-01T08:00:00Z',false); select rollover_bay_activity_year(); select rollover_bay_activity_year();`);
member=await row(33363); assert.equal(Number(member.available_points),0); assert.equal(member.links._activityYear,2028);
assert.equal((await db.query('select * from member_year_archives')).rows.length,4,'Next year archives independently and idempotently');
assert.equal((await db.query('select body from posts')).rows[0].body,'Real history remains');
await db.exec('set role anon');
await assert.rejects(db.query('select * from member_year_archives'),/permission denied/);
await assert.rejects(db.query('select ensure_member_activity_year(33363)'),/permission denied/);
await db.exec('reset role'); await db.close();
console.log('Annual activity passed: Pacific midnight, wallet snapshots, retained rank/collectibles/Crypti, background awards, repeated rollover, private access.');
