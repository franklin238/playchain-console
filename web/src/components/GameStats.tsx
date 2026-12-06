import { useEffect, useMemo, useState } from "react";
import { useArcade, type GameEntry } from "../arcade/store";
import { refreshActivity, useActivity } from "../arcade/activity";
import { rpc, supaEnabled } from "../lib/supa";
import { formatWif } from "../web3/tokens";
import { formatUsd, readTipInfo, tipsEnabled } from "../web3/tips";
import { lastDays, MiniBars } from "./MiniBars";

interface GameNumbers {
  plays: number;
  players: number;
  minutes: number;
  best: number | null;
  daily: { day: string; plays: number; minutes: number }[];
}

const DAYS = 14;

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-bg-2 px-3 py-2.5">
      <div className="text-xs font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className="font-display text-xl font-extrabold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  );
}

/** A developer's numbers for one game: plays and minutes (Supabase), votes, earnings and tips (onchain), and ratings. */
export function GameStats({ game }: { game: GameEntry }) {
  const { decimals, epoch, epochEndsAt } = useArcade();
  const rows = useActivity((s) => s.rows);
  const slug = game.meta?.slug ?? "";
  const [nums, setNums] = useState<GameNumbers | null>(null);
  const [rating, setRating] = useState<{ up: number; down: number } | null>(null);
  const [tips, setTips] = useState<bigint | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void refreshActivity();
    if (supaEnabled() && slug) {
      rpc<GameNumbers>("playchain_game_stats", { game: slug, days: DAYS }).then(setNums).catch(() => setFailed(true));
      rpc<{ up: number; down: number }>("game_reviews", { game: slug }).then(setRating).catch(() => {});
    }
    if (game.id != null && tipsEnabled()) readTipInfo(BigInt(game.id)).then((t) => setTips(t.total)).catch(() => {});
  }, [slug, game.id]);

  const days = useMemo(() => lastDays(DAYS), []);
  const votes = useMemo(() => rows.filter((r) => r.kind === "vote" && r.gameId === game.id), [rows, game.id]);
  const earned = votes.reduce((a, r) => a + (r.kind === "vote" ? r.toDev : 0n), 0n);
  const voters = new Set(votes.map((r) => r.who.toLowerCase())).size;

  // Votes per UTC day. Voting days (epochs) are one day long, ending at epochEndsAt for the current one.
  const voteBars = days.map(({ day, label }) => {
    let sum = 0n;
    for (const r of votes) {
      if (r.kind !== "vote") continue;
      const end = epochEndsAt - Number(epoch - r.epoch) * 86_400;
      if (Math.floor((end - 1) / 86_400) === day) sum += r.amount;
    }
    return { label, value: Number(sum / 10n ** BigInt(Math.max(decimals - 2, 0))) / 100 };
  });
  const playBars = days.map(({ iso, label }) => ({ label, value: nums?.daily.find((d) => d.day === iso)?.plays ?? 0 }));

  return (
    <div className="mt-3 grid gap-4 rounded-xl border border-line bg-surface-2/40 p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Plays" value={nums ? nums.plays.toLocaleString("en-US") : "…"} hint={`last ${DAYS} days`} />
        <Tile label="Players" value={nums ? nums.players.toLocaleString("en-US") : "…"} hint={nums ? `${nums.minutes.toLocaleString("en-US")} min played` : undefined} />
        <Tile label="You earned" value={`${formatWif(earned, decimals)} WIF`} hint={`from ${votes.length} vote${votes.length === 1 ? "" : "s"} by ${voters} player${voters === 1 ? "" : "s"}`} />
        <Tile
          label={tips != null ? "Tips" : "Rating"}
          value={tips != null ? `${formatUsd(tips)} USDG` : rating ? `👍 ${rating.up} · 👎 ${rating.down}` : "…"}
          hint={tips != null && rating ? `👍 ${rating.up} · 👎 ${rating.down}` : undefined}
        />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <MiniBars title="Plays per day" bars={playBars} />
        <MiniBars title="$WIF voted per day" bars={voteBars} format={(v) => `${v.toLocaleString("en-US")} WIF`} />
      </div>
      {(failed || !supaEnabled()) && <p className="text-xs text-muted">Play numbers aren't available right now. Votes and earnings come straight from the chain.</p>}
      <p className="text-xs text-muted">Plays count when your game finishes loading (send playchain:ready). Votes and earnings are read from the PlayChain contract.</p>
    </div>
  );
}
