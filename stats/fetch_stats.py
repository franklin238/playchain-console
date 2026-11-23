"""Fetch PlayChain's stats totals from Supabase (the playchain_stats function in summary.sql).

    python stats/fetch_stats.py            # last 30 days
    python stats/fetch_stats.py 7          # last 7 days

Uses the public (publishable) key from web/.env.production, which can only read totals.
Prints a summary and saves the full JSON to stats/out/stats-<date>-<days>d.json.
"""
import datetime
import json
import pathlib
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent


def env(name: str) -> str:
    for line in (ROOT / "web" / ".env.production").read_text(encoding="utf-8").splitlines():
        if line.startswith(name + "="):
            return line.split("=", 1)[1].strip()
    sys.exit(f"{name} is not set in web/.env.production")


def fetch(days: int) -> dict:
    url = env("VITE_SUPABASE_URL").rstrip("/").removesuffix("/rest/v1") + "/rest/v1/rpc/playchain_stats"
    key = env("VITE_SUPABASE_KEY")
    req = urllib.request.Request(url, data=json.dumps({"days": days}).encode(), method="POST",
                                 headers={"apikey": key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main() -> None:
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    try:
        data = fetch(days)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            sys.exit("The summary function isn't there yet: run stats/summary.sql in the Supabase SQL Editor first.")
        raise
    out = ROOT / "stats" / "out"
    out.mkdir(exist_ok=True)
    path = out / f"stats-{datetime.date.today()}-{days}d.json"
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")

    t = data["totals"]
    print(f"Last {data['days']} days: {t['visits']} visits, {t['plays']} plays, "
          f"{t['minutes_played']} minutes played, {t['visits_that_played']} visits played a game")
    print("\nGames")
    for g in data["games"]:
        print(f"  {g['game']:<16} {g['plays']:>5} plays  {g['minutes_played']:>7} min  best {g['best_score']}")
    print("\nSources")
    for s in data["sources"]:
        print(f"  {s['source']:<24} {s['visits']:>5}")
    print("\nDevices")
    for d in data["devices"]:
        print(f"  {d['device']:<10} {d['visits']:>5} visits {d['plays']:>5} plays")
    print(f"\nSaved {path}")


if __name__ == "__main__":
    main()
