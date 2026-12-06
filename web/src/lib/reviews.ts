// Ratings and short reviews (stats/features.sql: reviews, game_reviews). One per game per
// browser; the reviewer id is random and lives in this browser only. The owner can hide any review.
import { readJson, writeJson } from "./storage";
import { insert, rpc } from "./supa";

export interface ReviewSummary {
  up: number;
  down: number;
  reviews: { rating: 1 | -1; body: string; at: string }[];
}

const REVIEWER_KEY = "pc.reviewer";
const RATED_KEY = "pc.rated";

export function reviewerId(): string {
  let id = readJson<string | null>(REVIEWER_KEY, null);
  if (!id || id.length < 8) {
    id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    writeJson(REVIEWER_KEY, id);
  }
  return id;
}

/** This browser's rating of a game, if it gave one. */
export const myRating = (slug: string): 1 | -1 | null => readJson<Record<string, 1 | -1>>(RATED_KEY, {})[slug] ?? null;

/** Problems with a review's text, or null when it's fine (empty is fine: a thumb alone is a rating). */
export function checkReviewText(body: string): string | null {
  const t = body.trim();
  if (!t) return null;
  if (t.length < 2) return "Write a little more, or leave it empty.";
  if (t.length > 280) return "Keep it under 280 characters.";
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|io|xyz|net|org|app|gg)\b/i.test(t)) return "No links in reviews, please.";
  return null;
}

export const fetchReviews = (slug: string) => rpc<ReviewSummary>("game_reviews", { game: slug });

/** Send a rating. Resolves "ok" or "already" (this browser rated it before). */
export async function sendReview(slug: string, rating: 1 | -1, body: string): Promise<"ok" | "already"> {
  const problem = checkReviewText(body);
  if (problem) throw new Error(problem);
  const result = await insert("reviews", { game: slug, rating, body: body.trim() || null, reviewer: reviewerId() });
  writeJson(RATED_KEY, { ...readJson<Record<string, 1 | -1>>(RATED_KEY, {}), [slug]: rating });
  return result === "duplicate" ? "already" : "ok";
}

/** "92% positive" style summary, or null with no ratings. */
export function positive(s: Pick<ReviewSummary, "up" | "down">): number | null {
  const total = s.up + s.down;
  return total ? Math.round((s.up / total) * 100) : null;
}
