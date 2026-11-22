-- PlayChain play stats: run this once in Supabase (SQL Editor -> New query -> paste -> Run).
--
-- The website adds rows to one table, public.events. It can only ADD rows: it can't read,
-- change or delete them. Only you, signed in to Supabase, can read them.
-- Nothing personal is stored: no wallet address, no name, no IP address, no cookie.
-- "visit" is a random id that lives only while one browser tab is open.

-- Safety check: stop if this project already has a different "events" table (for example from
-- an older project), so this script never changes the rules on someone else's data.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'events')
     and not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'events' and column_name = 'visit') then
    raise exception 'This project already has a different "events" table. Use a new Supabase project for PlayChain stats.';
  end if;
end $$;

create table if not exists public.events (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  kind    text not null check (kind in ('visit', 'play', 'end')),
  visit   text not null check (char_length(visit) between 8 and 40),
  game    text check (char_length(game) <= 60),           -- game slug, e.g. 'neon-tide'
  seconds integer check (seconds between 0 and 86400),    -- 'end' rows: time played since the last 'end'
  score   bigint check (score >= 0),                      -- 'end' rows: best score this play, if the game reports one
  device  text check (device in ('phone', 'tablet', 'computer')),
  source  text check (char_length(source) <= 100),        -- 'visit' rows: the site the visitor came from
  page    text check (char_length(page) <= 100)           -- 'visit' rows: the first page they opened
);

create index if not exists events_at_idx on public.events (at);
create index if not exists events_game_idx on public.events (game) where game is not null;

-- The website (the "anon" role) may insert these columns and nothing else.
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant insert (kind, visit, game, seconds, score, device, source, page) on public.events to anon;
drop policy if exists "the site adds events" on public.events;
create policy "the site adds events" on public.events for insert to anon with check (true);

-- Ready-made views. They live in the "stats" schema, which the website API can't reach.
create schema if not exists stats;
revoke all on schema stats from anon, authenticated;

-- One row per day: visits, plays and hours played.
create or replace view stats.daily as
select date_trunc('day', at)::date                                   as day,
       count(*) filter (where kind = 'visit')                         as visits,
       count(*) filter (where kind = 'play')                          as plays,
       count(distinct visit) filter (where kind = 'play')             as visitors_who_played,
       round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 3600.0, 1) as hours_played
from public.events
group by 1
order by 1 desc;

-- One row per game, most played first.
create or replace view stats.games as
select game,
       count(*) filter (where kind = 'play')                          as plays,
       count(distinct visit) filter (where kind = 'play')             as players,
       round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 3600.0, 1) as hours_played,
       round(coalesce(sum(seconds) filter (where kind = 'end'), 0)
             / nullif(count(*) filter (where kind = 'play'), 0) / 60.0, 1)        as avg_minutes_per_play,
       max(score)                                                     as best_score,
       max(at)                                                        as last_played
from public.events
where game is not null
group by game
order by plays desc;

-- Where visitors came from.
create or replace view stats.sources as
select coalesce(nullif(source, ''), '(direct or unknown)') as source,
       count(*)                                            as visits
from public.events
where kind = 'visit'
group by 1
order by visits desc;

-- Phones vs computers.
create or replace view stats.devices as
select device,
       count(*) filter (where kind = 'visit') as visits,
       count(*) filter (where kind = 'play')  as plays
from public.events
group by device
order by visits desc;
