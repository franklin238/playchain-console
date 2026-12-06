import { useNavigate } from "react-router";
import type { GameEntry } from "../arcade/store";
import { localize } from "../games/meta";
import { currentStreak, dailyQuests, useProgress } from "../stores/progress";
import { Icon } from "./Icon";

const today = () => Math.floor(Date.now() / 86_400_000);

/** The home page's "Your day": play streak, today's three quests, and the games to jump back into. */
export function YourDay({ games, canVote }: { games: GameEntry[]; canVote: boolean }) {
  const navigate = useNavigate();
  const p = useProgress();
  const streak = currentStreak(p.playDays ?? []);
  const playedToday = (p.playDays ?? []).includes(today());
  const quests = dailyQuests(p).filter((q) => canVote || q.id !== "vote");
  const doneCount = quests.filter((q) => q.done).length;

  const recent = Object.entries(p.lastPlayed ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([slug]) => games.find((g) => g.meta?.slug === slug && g.active))
    .filter((g): g is GameEntry => !!g)
    .slice(0, 3);

  return (
    <section aria-label="Your day" className="mb-8 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="grid gap-3 rounded-2xl border border-line bg-surface/90 p-4 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-5">
        <div className="flex items-center gap-3 sm:flex-col sm:gap-1 sm:px-2 sm:text-center">
          <span className={`font-display text-4xl font-extrabold tabular-nums ${streak ? "text-accent-2" : "text-muted"}`} aria-hidden="true">
            {streak ? "🔥" : "○"} {streak}
          </span>
          <span className="text-sm text-muted">
            {streak === 0 ? "Start a streak today" : playedToday ? `day${streak === 1 ? "" : "s"} in a row` : "Play today to keep it"}
          </span>
        </div>
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold">Today's quests</h2>
            <span className="text-sm tabular-nums text-muted">{doneCount}/{quests.length}</span>
          </div>
          <ul className="grid gap-1.5">
            {quests.map((q) => (
              <li key={q.id} className={`flex items-center gap-2.5 text-sm ${q.done ? "text-fg" : "text-fg/80"}`}>
                <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${q.done ? "border-accent bg-accent text-on-accent" : "border-line-strong"}`}>
                  {q.done && <Icon name="check" className="size-3.5" />}
                </span>
                <span className={q.done ? "line-through decoration-fg/40" : ""}>{q.title}</span>
                {q.progress && !q.done && <span className="ml-auto tabular-nums text-muted">{q.progress[0]}/{q.progress[1]}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface/90 p-4">
        <h2 className="mb-2 font-display text-lg font-extrabold">{recent.length ? "Continue playing" : "Pick up a game"}</h2>
        {recent.length ? (
          <div className="grid grid-cols-3 gap-2.5">
            {recent.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => navigate(`/play/${g.key}`)}
                aria-label={`Continue playing ${g.meta!.name}`}
                className="group overflow-hidden rounded-xl border border-line bg-bg-2 text-left hover:border-accent focus-visible:border-accent"
              >
                <div className="relative aspect-video overflow-hidden bg-black">
                  <img src={localize(g.meta!.cover)} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  <span className="absolute bottom-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-accent text-on-accent opacity-90">
                    <Icon name="play" className="size-3.5" />
                  </span>
                </div>
                <div className="truncate px-2 py-1.5 text-xs font-bold sm:text-sm">{g.meta!.name}</div>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">The games you play show up here, so you can jump straight back in. Every game is free.</p>
        )}
      </div>
    </section>
  );
}
