import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { refreshActivity, useActivity } from "../arcade/activity";
import { shelfGames, useArcade } from "../arcade/store";
import { Section } from "../components/controls";
import { Footer } from "../components/Footer";
import { lastDays, MiniBars } from "../components/MiniBars";
import { Screen } from "../components/Screen";
import { rpc, supaEnabled } from "../lib/supa";
import { formatWif } from "../web3/tokens";

interface Summary {
  totals: { visits: number; plays: number; visits_that_played: number; minutes_played: number };
  games: { game: string; plays: number; players: number; minutes_played: number; avg_minutes_per_play: number | null; best_score: number | null }[];
  daily: { day: string; visits: number; plays: number; minutes_played: number }[];
}

const DAYS = 30;
const n = (v: number) => v.toLocaleString("en-US");

function Hero({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface/90 p-5">
      <div className="text-sm font-bold uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="mt-1 font-display text-4xl font-extrabold tabular-nums">{value}</div>
      <div className="text-sm text-muted">{hint}</div>
    </div>
  );
}

/** PlayChain in numbers: plays and players (Supabase totals), burns and payouts (onchain). */
export default function StatsScreen() {
  const { games, decimals, mode } = useArcade();
  const activity = useActivity();
  const [sum, setSum] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void refreshActivity();
    if (supaEnabled()) rpc<Summary>("playchain_stats", { days: DAYS }).then(setSum).catch(() => setFailed(true));
    else setFailed(true);
  }, []);

  const days = useMemo(() => lastDays(DAYS), []);
  const playBars = days.map(({ iso, label }) => ({ label, value: sum?.daily.find((d) => d.day === iso)?.plays ?? 0 }));
  const shelf = shelfGames(games);
  const nameOf = (slug: string) => shelf.find((g) => g.meta?.slug === slug)?.meta?.name ?? slug;
  const t = activity.totals;
  const wif = (v: bigint) => `${formatWif(v, decimals)}`;

  return (
    <Screen title="PlayChain in numbers" subtitle={`Live numbers: plays and players over the last ${DAYS} days, and every $WIF vote since launch, straight from the chain.`}>
      <div className="grid max-w-5xl gap-2">
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Hero label="Games played" value={sum ? n(sum.totals.plays) : failed ? "—" : "…"} hint={`last ${DAYS} days`} />
          <Hero label="Minutes played" value={sum ? n(Math.round(sum.totals.minutes_played)) : failed ? "—" : "…"} hint={sum ? `${n(sum.totals.visits_that_played)} visits played a game` : "across every game"} />
          <Hero label="$WIF burned" value={wif(t.burned)} hint={`by ${n(t.votes)} votes and ${n(t.listings)} listings`} />
          <Hero label="Paid to developers" value={`${wif(t.toDevs)} WIF`} hint={`${n(t.voters)} players have voted`} />
        </div>

        {sum && (
          <Section title="Plays per day">
            <div className="rounded-2xl border border-line bg-surface/90 p-5">
              <MiniBars title={`Games started, last ${DAYS} days`} bars={playBars} height={140} />
            </div>
          </Section>
        )}

        {sum && sum.games.length > 0 && (
          <Section title="Most played this month">
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface/90">
              <table className="w-full min-w-[36rem] text-left">
                <thead className="text-sm uppercase tracking-wide text-muted">
                  <tr><th className="px-4 py-3">Game</th><th className="px-4 py-3 text-right">Plays</th><th className="px-4 py-3 text-right">Players</th><th className="px-4 py-3 text-right">Minutes</th><th className="px-4 py-3 text-right">Avg. per play</th><th className="px-4 py-3 text-right">$WIF voted</th></tr>
                </thead>
                <tbody className="tabular-nums">
                  {sum.games.map((g, i) => {
                    const entry = shelf.find((s) => s.meta?.slug === g.game);
                    return (
                      <tr key={g.game} className="border-t border-line">
                        <td className="px-4 py-2.5 font-bold">
                          <span className="mr-2 text-muted">{i + 1}</span>
                          {entry ? <Link className="hover:text-accent-text" to={`/game/${entry.key}`}>{nameOf(g.game)}</Link> : nameOf(g.game)}
                        </td>
                        <td className="px-4 py-2.5 text-right">{n(g.plays)}</td>
                        <td className="px-4 py-2.5 text-right">{n(g.players)}</td>
                        <td className="px-4 py-2.5 text-right">{n(Math.round(g.minutes_played))}</td>
                        <td className="px-4 py-2.5 text-right">{g.avg_minutes_per_play != null ? `${g.avg_minutes_per_play} min` : "—"}</td>
                        <td className="px-4 py-2.5 text-right">{entry ? wif(entry.totalVotes) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        )}

        {failed && (
          <p className="text-muted">Play numbers aren't available right now. The $WIF numbers above come straight from {mode === "live" ? "the chain" : "this preview"}.</p>
        )}
        <p className="mt-4 text-sm text-muted">
          How this is counted: a play is a game that finished loading in the PlayChain player; minutes count only while the game is on screen. We store no
          names, wallets, IP addresses or cookies for these numbers. Votes, burns and payouts are public onchain, see{" "}
          <Link className="font-bold text-accent-text" to="/activity">Activity</Link>.
        </p>
      </div>
      <Footer />
    </Screen>
  );
}
