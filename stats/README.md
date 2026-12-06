# PlayChain play stats (Supabase)

The live site records three kinds of rows in a free Supabase Postgres database:

| kind  | when                                   | what it holds                                       |
|-------|----------------------------------------|-----------------------------------------------------|
| visit | someone opens the site (once per tab)  | device (phone/tablet/computer), the site they came from, first page |
| play  | a game finishes loading in the player  | game slug (`neon-tide`, `hollow-kingdom`, `signal-lost`, `gloam-vesper`, ...) |
| end   | the player leaves, or hides the tab    | seconds played (only while the tab was showing), best score |

Nothing personal is stored: no wallet address, name, IP address or cookie. The `visit` id is random
and lasts only while one browser tab is open. The site can only **add** rows; only you, signed in to
Supabase, can read them. Automated browsers and local development are not counted.

## Set it up (about 5 minutes)

1. Go to <https://supabase.com>, sign in (GitHub sign-in works) and click **New project**.
   Name it `playchain`, pick the region closest to your players, and set a database password
   (keep it to yourself; PlayChain never needs it). Wait for the project to start.
2. Open **SQL Editor** → **New query**, paste all of [`setup.sql`](setup.sql) and click **Run**.
   It should say "Success. No rows returned".
3. Open **Project Settings** → **API Keys** (or **Connect**) and copy two values:
   - the **Project URL**, like `https://abcdefghijkl.supabase.co`
   - the **publishable** key (`sb_publishable_...`), or on older projects the **anon public** key.

   **Never** copy the **secret** / **service_role** key. The site refuses to use one anyway.
4. Put them in `web/.env.production`:

   ```
   VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
   VITE_SUPABASE_KEY=sb_publishable_...
   ```

   Push, and Vercel redeploys. The publishable key is designed to be public: with `setup.sql`'s
   rules it can only add rows.

## Read the data

**SQL Editor** → paste a query from [`queries.sql`](queries.sql) → **Run**. The quickest ones:

```sql
select * from stats.games;    -- most played games: plays, players, hours, avg minutes, best score
select * from stats.daily;    -- visits, plays and hours played per day
select * from stats.sources;  -- where visitors came from (x.com, github.com, ...)
select * from stats.devices;  -- phones vs computers
```

The **Table Editor** → `events` shows the raw rows, and every result can be downloaded as CSV.

## Totals for charts (read-only summary)

[`summary.sql`](summary.sql) adds one function, `public.playchain_stats(days)`, which the public key
may call. It returns **totals only** (plays per game, visits per day, minutes played, sources,
devices, busiest hours), never raw rows or visit ids. Run it once in the SQL Editor after `setup.sql`.

Then anyone with this repo can fetch the latest totals without a password:

```
python stats/fetch_stats.py        # last 30 days
python stats/fetch_stats.py 7      # last 7 days
```

It prints a summary and saves the JSON in `stats/out/`, ready for charts. Test rows from the
setup check (`setup-check...`) are left out.

## Features: contact, website approval, reviews, developer stats

Run [`features.sql`](features.sql) once in the SQL Editor (paste all, Run). It creates:

| Table / function | What it's for | What you do |
|---|---|---|
| `messages` | the Contact page form | read new messages in Table Editor → messages |
| `site_requests` | developers asking for their website to be approved | set `status` to `approved` (or `rejected`); approved sites work within a minute, no redeploy |
| `reviews` | thumbs up/down and short reviews on game pages | set `hidden` to `true` to remove one |
| `playchain_game_stats(game, days)` | each developer's dashboard | nothing |

The site can only add rows to these tables and read back totals, approved websites and
visible reviews. Nothing personal.

## Notes

- A "visit" is one browser tab, so one person on two devices counts twice, and a reload in the
  same tab doesn't count again.
- Time played is summed from `end` rows. If a browser is killed without hiding the tab first,
  that last stretch is lost; the play itself is still counted.
- The free Supabase plan pauses projects that go quiet for a while. If yours pauses, **Restore**
  in the dashboard brings it back with the data intact (rows sent while paused are lost).
- To test from your own computer, add `VITE_STATS_LOCAL=1` to `web/.env.development.local`.
