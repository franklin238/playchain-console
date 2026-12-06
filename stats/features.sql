-- PlayChain features: run this once in Supabase (SQL Editor -> New query -> paste ALL -> Run).
-- Safe to run again. Needs setup.sql (play stats) to have been run first, which it has.
--
-- It sets up, in one go:
--   1. messages         the Contact page form (same as support/setup.sql)
--   2. site_requests    developers asking for their website to be approved; you approve here
--   3. reviews          thumbs up/down and short reviews on game pages; you can hide any
--   4. playchain_game_stats(game, days)   one game's plays and minutes, for developer dashboards
--
-- The website can only ADD rows to these tables. It reads back only what the functions below
-- return: approved websites, visible reviews and per-game totals. Never anything personal.

-------------------------------------------------------------------------------------------
-- 1. Contact messages (only you can read them: Table Editor -> messages)
-------------------------------------------------------------------------------------------
create table if not exists public.messages (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  topic     text not null check (topic in ('bug', 'game', 'developer', 'wallet', 'partner', 'other')),
  message   text not null check (char_length(message) between 10 and 2000),
  reply_to  text check (reply_to is null or (char_length(reply_to) <= 254 and reply_to ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  game      text check (char_length(game) <= 60),
  page      text check (char_length(page) <= 100),
  device    text check (device in ('phone', 'tablet', 'computer')),
  status    text not null default 'new' check (status in ('new', 'read', 'replied', 'closed'))
);
create index if not exists messages_at_idx on public.messages (at desc);
alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant insert (topic, message, reply_to, game, page, device) on public.messages to anon;
drop policy if exists "the site adds messages" on public.messages;
create policy "the site adds messages" on public.messages for insert to anon with check (true);

-------------------------------------------------------------------------------------------
-- 2. Website approval requests
--    To approve: Table Editor -> site_requests -> set status to 'approved' (or 'rejected').
--    Approved websites can host games on PlayChain within a minute, no redeploy needed.
-------------------------------------------------------------------------------------------
create table if not exists public.site_requests (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  origin    text not null check (char_length(origin) <= 200 and origin ~ '^https://[a-z0-9.-]+(:[0-9]{1,5})?$'),
  meta_url  text check (meta_url is null or (char_length(meta_url) <= 256 and meta_url ~ '^https://')),
  game_name text check (char_length(game_name) <= 60),
  contact   text check (char_length(contact) <= 120),
  checks    jsonb check (checks is null or pg_column_size(checks) < 4000),
  status    text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note      text
);
create index if not exists site_requests_origin_idx on public.site_requests (origin);
alter table public.site_requests enable row level security;
revoke all on public.site_requests from anon, authenticated;
grant insert (origin, meta_url, game_name, contact, checks) on public.site_requests to anon;
drop policy if exists "developers ask for approval" on public.site_requests;
create policy "developers ask for approval" on public.site_requests for insert to anon with check (true);

-- Every approved website (the console adds them to its play allowlist).
create or replace function public.approved_sites()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct origin order by origin), '{}')
  from public.site_requests where status = 'approved';
$$;

-- Where a website's request stands: 'approved', 'rejected', 'pending' or 'none'.
create or replace function public.site_status(site text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case when bool_or(status = 'approved') then 'approved'
                 when bool_or(status = 'pending') then 'pending'
                 else 'rejected' end
     from public.site_requests where origin = lower(site)),
    'none');
$$;

-------------------------------------------------------------------------------------------
-- 3. Ratings and short reviews
--    To hide a review: Table Editor -> reviews -> set hidden to true.
-------------------------------------------------------------------------------------------
create table if not exists public.reviews (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  game      text not null check (game ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  rating    smallint not null check (rating in (-1, 1)),
  body      text check (body is null or char_length(body) between 2 and 280),
  reviewer  text not null check (char_length(reviewer) between 8 and 40), -- random per browser, not a person
  hidden    boolean not null default false,
  unique (game, reviewer)
);
create index if not exists reviews_game_idx on public.reviews (game, at desc);
alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant insert (game, rating, body, reviewer) on public.reviews to anon;
drop policy if exists "players review games" on public.reviews;
create policy "players review games" on public.reviews for insert to anon with check (true);

-- A game's thumbs and its latest visible written reviews (no reviewer ids).
create or replace function public.game_reviews(game text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'up',   (select count(*) from public.reviews r where r.game = $1 and r.rating = 1 and not r.hidden),
    'down', (select count(*) from public.reviews r where r.game = $1 and r.rating = -1 and not r.hidden),
    'reviews', coalesce((
      select jsonb_agg(jsonb_build_object('rating', x.rating, 'body', x.body, 'at', x.at) order by x.at desc)
      from (select rating, body, at from public.reviews r
            where r.game = $1 and not r.hidden and r.body is not null
            order by at desc limit 20) x), '[]'::jsonb)
  );
$$;

-------------------------------------------------------------------------------------------
-- 4. One game's numbers, for its developer's dashboard (totals only)
-------------------------------------------------------------------------------------------
create or replace function public.playchain_game_stats(game text, days integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $$
  with e as (
    select * from public.events
    where events.game = $1
      and at >= now() - make_interval(days => least(greatest(coalesce($2, 30), 1), 366))
      and visit not like 'setup-check%'
  )
  select jsonb_build_object(
    'days', least(greatest(coalesce($2, 30), 1), 366),
    'plays',   (select count(*) from e where kind = 'play'),
    'players', (select count(distinct visit) from e where kind = 'play'),
    'minutes', (select round(coalesce(sum(seconds), 0) / 60.0, 1) from e where kind = 'end'),
    'best',    (select max(score) from e),
    'daily', coalesce((
      select jsonb_agg(d order by d.day) from (
        select (date_trunc('day', at))::date as day,
               count(*) filter (where kind = 'play') as plays,
               round(coalesce(sum(seconds) filter (where kind = 'end'), 0) / 60.0, 1) as minutes
        from e group by 1) d), '[]'::jsonb)
  );
$$;

-- Only these functions are callable with the public key.
revoke all on function public.approved_sites() from public, anon, authenticated;
revoke all on function public.site_status(text) from public, anon, authenticated;
revoke all on function public.game_reviews(text) from public, anon, authenticated;
revoke all on function public.playchain_game_stats(text, integer) from public, anon, authenticated;
grant execute on function public.approved_sites() to anon, authenticated;
grant execute on function public.site_status(text) to anon, authenticated;
grant execute on function public.game_reviews(text) to anon, authenticated;
grant execute on function public.playchain_game_stats(text, integer) to anon, authenticated;
