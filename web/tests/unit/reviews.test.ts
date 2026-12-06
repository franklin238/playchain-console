import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/console.config", () => ({
  consoleConfig: { statsUrl: "https://demo.supabase.co", statsKey: "sb_publishable_test", links: {} },
}));

// PlayChain reads storage through window.localStorage (lib/storage.ts).
const store = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
};

const reviews = await import("../../src/lib/reviews");

describe("review text", () => {
  it("allows a thumb alone or a short kind note", () => {
    expect(reviews.checkReviewText("")).toBeNull();
    expect(reviews.checkReviewText("Loved the daily tide!")).toBeNull();
  });
  it("refuses links and walls of text", () => {
    expect(reviews.checkReviewText("free tokens at scam.xyz")).toMatch(/links/);
    expect(reviews.checkReviewText("see https://x.co")).toMatch(/links/);
    expect(reviews.checkReviewText("x".repeat(281))).toMatch(/280/);
  });
  it("summarises ratings", () => {
    expect(reviews.positive({ up: 9, down: 1 })).toBe(90);
    expect(reviews.positive({ up: 0, down: 0 })).toBeNull();
  });
});

describe("sendReview", () => {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  let status = 201;
  beforeEach(() => {
    sent.length = 0;
    status = 201;
    store.clear();
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(null, { status });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("adds one row with a stable random reviewer id and remembers the rating", async () => {
    expect(await reviews.sendReview("neon-tide", 1, "  Great waves  ")).toBe("ok");
    expect(sent[0].url).toBe("https://demo.supabase.co/rest/v1/reviews");
    expect(sent[0].body).toMatchObject({ game: "neon-tide", rating: 1, body: "Great waves" });
    const id = sent[0].body.reviewer as string;
    expect(id.length).toBeGreaterThanOrEqual(8);
    expect(reviews.myRating("neon-tide")).toBe(1);
    await reviews.sendReview("signal-lost", -1, "");
    expect(sent[1].body).toMatchObject({ reviewer: id, body: null });
  });

  it("reports a second rating of the same game as already done", async () => {
    status = 409;
    expect(await reviews.sendReview("neon-tide", 1, "")).toBe("already");
  });

  it("never sends a review with a link", async () => {
    await expect(reviews.sendReview("neon-tide", 1, "go to spam.gg")).rejects.toThrow(/links/);
    expect(sent).toHaveLength(0);
  });
});
