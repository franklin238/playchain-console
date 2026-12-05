-- PlayChain support messages: run this once in Supabase (SQL Editor -> New query -> paste -> Run).
-- Uses the same project as the play stats. Safe to run again.
--
-- The Contact page adds one row per message. The website can only ADD rows: it can't read,
-- change or delete them. Only you, signed in to Supabase, can read them
-- (Table Editor -> messages, or the queries at the bottom).
-- A reply address is stored only if the sender types one.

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

-- Handy queries (run one at a time):
--   select * from public.messages where status = 'new' order by at desc;     -- new messages
--   update public.messages set status = 'replied' where id = 12;             -- mark one as answered
--   select topic, count(*) from public.messages group by topic order by 2 desc;
