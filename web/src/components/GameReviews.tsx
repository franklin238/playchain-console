import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { checkReviewText, fetchReviews, myRating, positive, sendReview, type ReviewSummary } from "../lib/reviews";
import { supaEnabled } from "../lib/supa";
import { useProgress } from "../stores/progress";
import { Button } from "./controls";

const thumb = (r: 1 | -1) => (r === 1 ? "👍" : "👎");

/** Thumbs up/down and short reviews for one game. Players rate games they've played. */
export function GameReviews({ slug, name }: { slug: string; name: string }) {
  const played = useProgress((s) => (s.plays[slug] ?? 0) > 0);
  const [data, setData] = useState<ReviewSummary | null>(null);
  const [mine, setMine] = useState<1 | -1 | null>(() => myRating(slug));
  const [pick, setPick] = useState<1 | -1 | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  const load = useCallback(() => {
    fetchReviews(slug).then(setData).catch(() => setData({ up: 0, down: 0, reviews: [] }));
  }, [slug]);
  useEffect(() => { if (supaEnabled()) load(); }, [load]);

  if (!supaEnabled()) return null;
  const pct = data ? positive(data) : null;
  const total = data ? data.up + data.down : 0;
  const problem = checkReviewText(body);

  const send = async () => {
    if (!pick) return;
    setSending(true);
    setMsg(null);
    try {
      const r = await sendReview(slug, pick, body);
      setMine(pick);
      setMsg(r === "already" ? { text: "You've already rated this game from this browser." } : { text: "Thanks! Your rating is in." });
      setBody("");
      load();
    } catch (e) {
      // Our own checks (links, length) explain themselves; anything from the server gets plain words.
      const own = e instanceof Error && !/HTTP|fetch|configured/i.test(e.message) && e.message.length < 80;
      setMsg({ text: own ? (e as Error).message : "Your rating couldn't be saved right now. Please try again later.", bad: true });
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label={`Ratings for ${name}`} className="mt-8">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-display text-xl font-extrabold">Player ratings</h2>
        <span className="text-sm text-muted">
          {pct == null ? "No ratings yet" : `${pct}% positive · ${total} rating${total === 1 ? "" : "s"}`}
        </span>
      </div>
      {pct != null && (
        <div className="mb-4 flex h-2 max-w-md overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${pct}% of ratings are positive`}>
          <div className="bg-accent" style={{ width: `${pct}%` }} />
        </div>
      )}

      {mine ? (
        <p className="mb-4 text-sm text-muted">You rated this game {thumb(mine)}.</p>
      ) : !played ? (
        <p className="mb-4 text-sm text-muted">Play it first, then come back to rate it.</p>
      ) : (
        <div className="mb-5 grid max-w-xl gap-3 rounded-xl border border-line bg-surface/90 p-4">
          <div className="flex items-center gap-2">
            <span className="mr-1 font-semibold">Did you enjoy it?</span>
            {([1, -1] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={pick === r}
                onClick={() => setPick(r)}
                className={`rounded-lg border px-3 py-1.5 text-lg ${pick === r ? "border-accent bg-accent/15" : "border-line-strong hover:border-fg"}`}
                aria-label={r === 1 ? "Yes, thumbs up" : "No, thumbs down"}
              >
                {thumb(r)}
              </button>
            ))}
          </div>
          {pick && (
            <>
              <label className="block">
                <span className="text-sm font-semibold">A few words</span> <span className="text-sm text-muted">optional</span>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={pick === 1 ? "What did you like?" : "What could be better?"}
                  className="mt-1 w-full rounded-lg border-2 border-line-strong bg-bg-2 px-3 py-2 text-fg placeholder:text-muted"
                />
              </label>
              {problem && <p className="text-sm text-warn">{problem}</p>}
              <div className="flex items-center gap-3">
                <Button variant="primary" disabled={sending || !!problem} onClick={() => void send()}>{sending ? "Sending…" : "Post rating"}</Button>
                <span className="text-xs text-muted">Be kind. Reviews that break the rules are hidden.</span>
              </div>
            </>
          )}
        </div>
      )}
      {msg && <p className={`mb-4 text-sm ${msg.bad ? "text-danger" : "text-ok"}`} role="status">{msg.text}</p>}

      {data && data.reviews.length > 0 && (
        <ul className="grid gap-2">
          {data.reviews.map((r, i) => (
            <li key={`${r.at}-${i}`} className="flex gap-3 rounded-xl border border-line bg-surface/90 px-4 py-3">
              <span aria-label={r.rating === 1 ? "Thumbs up" : "Thumbs down"}>{thumb(r.rating)}</span>
              <span className="min-w-0 flex-1 break-words">{r.body}</span>
              <time className="shrink-0 text-xs text-muted" dateTime={r.at}>
                {new Date(r.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
              </time>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">
        Ratings are anonymous. See something that breaks the rules? <Link className="underline" to={`/contact?topic=game&game=${encodeURIComponent(slug)}`}>Report it</Link>.
      </p>
    </section>
  );
}
