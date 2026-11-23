-- PlayChain stats summary: run this once in Supabase (SQL Editor -> New query -> paste -> Run),
-- after setup.sql. Safe to run again: it replaces the function.
--
-- It adds ONE function, public.playchain_stats(days), that the public (publishable) key may call.
-- It returns TOTALS ONLY: plays per game, visits per day, time played, where visitors came from,
-- devices, busiest hours. It never returns rows, visit ids or anything per person. The raw
-- table stays unreadable to the public key.
--
-- Call it:  POST https://<project>.supabase.co/rest/v1/rpc/playchain_stats  body {"days": 30}
-- or in the SQL Editor:  select public.playchain_stats(30);

create or replace function public.playchain_stats(days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as (
    select *
    from public.events
    where at >= now() - make_interval(days => least(greatest(coalesce(days, 30), 1), 366))
      and visit not like 'setup-check%'          -- leave out test rows
  )
  select jsonb_build_object(
    'days', least(greatest(coalesce(days, 30), 1), 366),
    'generated_at', now(),

    'totals', (
      select jsonb_build_object(
        'visits',              count(*) filter (where kind = 'visit'),
        'plays',               count(*) filter (where kind = 'play'),
        'visits_that_played',  count(distinct visit) filter (where kind = 'play'),
        'minutes_played',      round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 60.0, 1)
      ) from e
    ),

    'games', coalesce((
      select jsonb_agg(g order by g.plays desc, g.game)
      from (
        select game,
               count(*) filter (where kind = 'play')                                   as plays,
               count(distinct visit) filter (where kind = 'play')                      as players,
               round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 60.0, 1)  as minutes_played,
               round(coalesce(sum(seconds) filter (where kind = 'end'), 0)
                     / nullif(count(*) filter (where kind = 'play'), 0) / 60.0, 1)     as avg_minutes_per_play,
               max(score)                                                              as best_score
        from e
        where game is not null
        group by game
      ) g
    ), '[]'::jsonb),

    'daily', coalesce((
      select jsonb_agg(d order by d.day)
      from (
        select (date_trunc('day', at))::date                                           as day,
               count(*) filter (where kind = 'visit')                                  as visits,
               count(*) filter (where kind = 'play')                                   as plays,
               round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 60.0, 1)  as minutes_played
        from e
        group by 1
      ) d
    ), '[]'::jsonb),

    'sources', coalesce((
      select jsonb_agg(s order by s.visits desc, s.source)
      from (
        select coalesce(nullif(source, ''), '(direct)') as source, count(*) as visits
        from e
        where kind = 'visit'
        group by 1
        order by 2 desc
        limit 15
      ) s
    ), '[]'::jsonb),

    'devices', coalesce((
      select jsonb_agg(v order by v.visits desc)
      from (
        select coalesce(device, 'unknown')            as device,
               count(*) filter (where kind = 'visit') as visits,
               count(*) filter (where kind = 'play')  as plays
        from e
        where kind in ('visit', 'play')
        group by 1
      ) v
    ), '[]'::jsonb),

    'hours_utc', coalesce((
      select jsonb_agg(h order by h.hour)
      from (
        select extract(hour from at)::int as hour, count(*) as plays
        from e
        where kind = 'play'
        group by 1
      ) h
    ), '[]'::jsonb)
  );
$$;

-- Only this function is callable with the public key; the table itself stays add-only.
revoke all on function public.playchain_stats(integer) from public, anon, authenticated;
grant execute on function public.playchain_stats(integer) to anon, authenticated;
