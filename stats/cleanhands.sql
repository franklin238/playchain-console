-- CLEAN HANDS game data: run this once in the PlayChain Supabase project
-- (SQL Editor -> New query -> paste -> Run). Running it again is safe.
--
-- What it stores: the same data the game kept in D:\CleanHands\data\cleanhands.db, now for
-- everyone who plays online (on PlayChain or at the game's own address):
--   cleanhands.runs      one row per finished run: anonymous player id, ending, final numbers,
--                        honest vs compromised choices, minutes played, phone or PC, where it was played
--   cleanhands.choices   one row per big choice in a run, with the four numbers before and after
--   cleanhands.timeline  the four numbers at the start of every scene of a run
--
-- Who can do what: the game can only ADD a finished run, through one checked function
-- (public.cleanhands_add_run). It cannot read, change or delete anything. The cleanhands schema
-- itself is not reachable from the website at all. Only you, signed in to Supabase, read it.
-- Nothing personal is stored: no name, no wallet, no IP address. player_id is a random id the
-- game makes once per browser.

create schema if not exists cleanhands;
revoke all on schema cleanhands from public, anon, authenticated;

create table if not exists cleanhands.runs (
  run_id              text primary key check (run_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  player_id           text check (player_id ~ '^player-[a-z0-9]{12}$'),
  ending_id           text not null check (ending_id ~ '^E(0[1-9]|10)$'),
  ending_title        text check (char_length(ending_title) <= 60),
  started_at          timestamptz,
  finished_at         timestamptz,
  minutes             numeric(8, 1),
  final_integrity     integer check (final_integrity between 0 and 100),
  final_credits       bigint  check (final_credits >= 0),
  final_heat          integer check (final_heat between 0 and 100),
  final_evidence      integer check (final_evidence between 0 and 10),
  honest_choices      integer not null default 0,
  compromised_choices integer not null default 0,
  device              text check (device in ('phone', 'pc')),
  played_in           text check (played_in in ('playchain', 'direct')),
  received_at         timestamptz not null default now()
);
create index if not exists runs_player_idx on cleanhands.runs (player_id);
create index if not exists runs_received_idx on cleanhands.runs (received_at);

create table if not exists cleanhands.choices (
  run_id           text not null references cleanhands.runs (run_id) on delete cascade,
  choice_id        text not null check (choice_id ~ '^C[0-9]{1,2}$'),
  act              text check (char_length(act) <= 20),
  scene_id         text check (char_length(scene_id) <= 40),
  prompt           text check (char_length(prompt) <= 400),
  option_id        text check (char_length(option_id) <= 12),
  option_text      text check (char_length(option_text) <= 400),
  kind             text check (kind in ('honest', 'compromise', 'neutral')),
  integrity_before integer, integrity_after integer,
  credits_before   bigint,  credits_after   bigint,
  heat_before      integer, heat_after      integer,
  evidence_before  integer, evidence_after  integer,
  primary key (run_id, choice_id)
);

create table if not exists cleanhands.timeline (
  run_id    text not null references cleanhands.runs (run_id) on delete cascade,
  step      integer not null,
  scene_id  text check (char_length(scene_id) <= 40),
  act       text check (char_length(act) <= 20),
  integrity integer,
  credits   bigint,
  heat      integer,
  evidence  integer,
  primary key (run_id, step)
);

-- A whole-number value from JSON, or null if it is missing, not a number or out of range.
create or replace function cleanhands.num(v jsonb, lo numeric, hi numeric)
returns bigint language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between lo and hi
              then round((v #>> '{}')::numeric)::bigint end
$$;

-- A short text from JSON (null if missing, not text, too long or not matching the pattern).
create or replace function cleanhands.txt(v jsonb, max_len integer, pattern text default null)
returns text language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'string' and char_length(v #>> '{}') <= max_len
                   and (pattern is null or (v #>> '{}') ~ pattern)
              then v #>> '{}' end
$$;

-- The four numbers {integrity, credits, heat, evidence}, all present and in range.
create or replace function cleanhands.ok_stats(s jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(s) = 'object'
     and cleanhands.num(s -> 'integrity', 0, 100) is not null
     and cleanhands.num(s -> 'credits', 0, 1e12) is not null
     and cleanhands.num(s -> 'heat', 0, 100) is not null
     and cleanhands.num(s -> 'evidence', 0, 10) is not null
$$;

-- The one door in: the game sends one finished run as JSON. Returns true when the run is stored
-- (or was already stored), false when it is refused. Same checks as the game's own server had,
-- plus limits for a public website: 20 runs an hour per player, 5,000 runs a day in total.
create or replace function public.cleanhands_add_run(run jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  rid   text := cleanhands.txt(run -> 'runId', 80, '^[A-Za-z0-9_-]+$');
  eid   text := cleanhands.txt(run -> 'endingId', 3, '^E(0[1-9]|10)$');
  pid   text := cleanhands.txt(run -> 'playerId', 19, '^player-[a-z0-9]{12}$');
  fin   jsonb := run -> 'final';
  st    bigint := cleanhands.num(run -> 'startedAt', 1e12, 1e13);
  en    bigint := cleanhands.num(run -> 'endedAt', 1e12, 1e13);
  c     jsonb;
  p     jsonb;
  b     jsonb;
  a     jsonb;
  step  integer := 0;
  dd    numeric;
  kind  text;
begin
  if run is null or jsonb_typeof(run) <> 'object' or pg_column_size(run) > 200000 then return false; end if;
  if rid is null or eid is null or not cleanhands.ok_stats(fin) then return false; end if;
  if run ? 'playerId' and pid is null then return false; end if;
  if exists (select 1 from cleanhands.runs r where r.run_id = rid) then return true; end if;
  if pid is not null and (select count(*) from cleanhands.runs r
                          where r.player_id = pid and r.received_at > now() - interval '1 hour') >= 20 then
    return false;
  end if;
  if (select count(*) from cleanhands.runs r where r.received_at > now() - interval '1 day') >= 5000 then
    return false;
  end if;

  insert into cleanhands.runs (run_id, player_id, ending_id, ending_title, started_at, finished_at, minutes,
                               final_integrity, final_credits, final_heat, final_evidence, device, played_in)
  values (rid, pid, eid, cleanhands.txt(run -> 'endingTitle', 60),
          case when st is not null then to_timestamp(st / 1000.0) end,
          case when en is not null then to_timestamp(en / 1000.0) end,
          case when st is not null and en is not null and en > st then round((en - st) / 60000.0, 1) end,
          cleanhands.num(fin -> 'integrity', 0, 100), cleanhands.num(fin -> 'credits', 0, 1e12),
          cleanhands.num(fin -> 'heat', 0, 100), cleanhands.num(fin -> 'evidence', 0, 10),
          cleanhands.txt(run -> 'device', 5, '^(phone|pc)$'),
          cleanhands.txt(run -> 'playedIn', 9, '^(playchain|direct)$'));

  if jsonb_typeof(run -> 'choices') = 'array' then
    for c in select x from jsonb_array_elements(run -> 'choices') with ordinality as t(x, n) where n <= 20 loop
      b := c -> 'before';
      a := c -> 'after';
      if cleanhands.txt(c -> 'id', 3, '^C[0-9]{1,2}$') is null or not cleanhands.ok_stats(b) or not cleanhands.ok_stats(a) then
        continue;
      end if;
      -- by what the choice means (the story's own Integrity effect), else by what it did
      dd := coalesce(nullif(cleanhands.num(c -> 'intent', -1000, 1000), 0),
                     cleanhands.num(a -> 'integrity', 0, 100) - cleanhands.num(b -> 'integrity', 0, 100));
      kind := case when dd > 0 then 'honest' when dd < 0 then 'compromise' else 'neutral' end;
      insert into cleanhands.choices (run_id, choice_id, act, scene_id, prompt, option_id, option_text, kind,
                                      integrity_before, integrity_after, credits_before, credits_after,
                                      heat_before, heat_after, evidence_before, evidence_after)
      values (rid, c ->> 'id', cleanhands.txt(c -> 'act', 20), cleanhands.txt(c -> 'scene', 40),
              cleanhands.txt(c -> 'prompt', 400), cleanhands.txt(c -> 'option', 12), cleanhands.txt(c -> 'text', 400), kind,
              cleanhands.num(b -> 'integrity', 0, 100), cleanhands.num(a -> 'integrity', 0, 100),
              cleanhands.num(b -> 'credits', 0, 1e12), cleanhands.num(a -> 'credits', 0, 1e12),
              cleanhands.num(b -> 'heat', 0, 100), cleanhands.num(a -> 'heat', 0, 100),
              cleanhands.num(b -> 'evidence', 0, 10), cleanhands.num(a -> 'evidence', 0, 10))
      on conflict do nothing;
    end loop;
  end if;

  if jsonb_typeof(run -> 'points') = 'array' then
    for p in select x from jsonb_array_elements(run -> 'points') with ordinality as t(x, n) where n <= 400 loop
      if cleanhands.txt(p -> 'scene', 40, '^[A-Za-z0-9_-]+$') is null or not cleanhands.ok_stats(p) then
        continue;
      end if;
      insert into cleanhands.timeline (run_id, step, scene_id, act, integrity, credits, heat, evidence)
      values (rid, step, p ->> 'scene', cleanhands.txt(p -> 'act', 20),
              cleanhands.num(p -> 'integrity', 0, 100), cleanhands.num(p -> 'credits', 0, 1e12),
              cleanhands.num(p -> 'heat', 0, 100), cleanhands.num(p -> 'evidence', 0, 10));
      step := step + 1;
    end loop;
  end if;

  update cleanhands.runs r
     set honest_choices      = (select count(*) from cleanhands.choices ch where ch.run_id = rid and ch.kind = 'honest'),
         compromised_choices = (select count(*) from cleanhands.choices ch where ch.run_id = rid and ch.kind = 'compromise')
   where r.run_id = rid;
  return true;
exception when others then
  return false;
end;
$$;

revoke all on function public.cleanhands_add_run(jsonb) from public;
grant execute on function public.cleanhands_add_run(jsonb) to anon, authenticated;

-- Ready-made views (read them in the SQL Editor: select * from cleanhands.endings;)

-- How often each ending is reached.
create or replace view cleanhands.endings as
select ending_id, min(ending_title) as ending_title, count(*) as runs,
       round(100.0 * count(*) / nullif((select count(*) from cleanhands.runs), 0), 1) as percent,
       round(avg(final_integrity), 1) as avg_integrity,
       round(avg(final_credits))      as avg_credits,
       round(avg(final_heat), 1)      as avg_heat,
       round(avg(honest_choices), 1)  as avg_honest_choices,
       round(avg(minutes), 1)         as avg_minutes
from cleanhands.runs group by ending_id order by ending_id;

-- What players pick at each big choice.
create or replace view cleanhands.choice_summary as
select choice_id, min(prompt) as prompt, option_id, min(option_text) as option_text, min(kind) as kind,
       count(*) as times_chosen,
       round(100.0 * count(*) / sum(count(*)) over (partition by choice_id), 1) as percent,
       round(avg(integrity_after - integrity_before), 1) as avg_integrity_change,
       round(avg(credits_after - credits_before))         as avg_credits_change
from cleanhands.choices
group by choice_id, option_id
order by (substring(choice_id from 2))::int, option_id;

-- One row per player (anonymous id).
create or replace view cleanhands.players as
select player_id, count(*) as runs, count(distinct ending_id) as different_endings,
       string_agg(distinct ending_id, ', ') as endings,
       round(avg(final_integrity), 1) as avg_integrity,
       sum(honest_choices) as honest_choices, sum(compromised_choices) as compromised_choices,
       min(finished_at) as first_run, max(finished_at) as last_run
from cleanhands.runs where player_id is not null
group by player_id order by runs desc;

-- One row per day.
create or replace view cleanhands.daily as
select date_trunc('day', received_at)::date as day, count(*) as runs,
       count(distinct player_id) as players,
       count(*) filter (where played_in = 'playchain') as on_playchain,
       count(*) filter (where played_in = 'direct')    as direct,
       count(*) filter (where device = 'phone')        as on_phones
from cleanhands.runs group by 1 order by 1 desc;

revoke all on all tables in schema cleanhands from public, anon, authenticated;
revoke all on all functions in schema cleanhands from public, anon, authenticated;
