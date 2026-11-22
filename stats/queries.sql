-- Handy PlayChain queries. Paste one into Supabase -> SQL Editor and press Run.
-- (Run setup.sql once first.)

-- 1. Most played games
select * from stats.games;

-- 2. Visits, plays and hours played per day
select * from stats.daily;

-- 3. Totals since launch
select count(*) filter (where kind = 'visit')                         as visits,
       count(*) filter (where kind = 'play')                          as plays,
       round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 3600.0, 1) as hours_played
from public.events;

-- 4. Where visitors came from (x.com, github.com, hackquest.io, ...)
select * from stats.sources;

-- 5. Phones vs computers
select * from stats.devices;

-- 6. Last 7 days, per game
select game, count(*) as plays
from public.events
where kind = 'play' and at > now() - interval '7 days'
group by game
order by plays desc;

-- 7. What share of visitors played at least one game
select round(100.0 * count(distinct visit) filter (where kind = 'play')
             / nullif(count(distinct visit) filter (where kind = 'visit'), 0), 1) as percent_who_played
from public.events;

-- 8. Games played per visit (did people try more than one?)
select games_tried, count(*) as visits
from (select visit, count(distinct game) as games_tried
      from public.events where kind = 'play' group by visit) t
group by games_tried
order by games_tried;

-- 9. Busiest hours of the day (UTC)
select extract(hour from at)::int as hour_utc, count(*) as plays
from public.events
where kind = 'play'
group by 1
order by 1;

-- 10. The latest 50 events, raw
select * from public.events order by at desc limit 50;
