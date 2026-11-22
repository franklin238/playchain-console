import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/console.config", () => ({
  consoleConfig: { statsUrl: "https://demo.supabase.co", statsKey: "sb_publishable_test" },
}));

const stats = await import("../../src/lib/stats");

describe("sourceOf", () => {
  it("keeps only the referring host", () => {
    expect(stats.sourceOf("https://www.x.com/gamersteeve/status/1?s=20", "playchain-console.vercel.app")).toBe("x.com");
    expect(stats.sourceOf("https://github.com/franklin238/playchain-console", "playchain-console.vercel.app")).toBe("github.com");
  });
  it("drops direct visits and our own pages", () => {
    expect(stats.sourceOf("", "playchain-console.vercel.app")).toBe("");
    expect(stats.sourceOf("https://playchain-console.vercel.app/game/1", "playchain-console.vercel.app")).toBe("");
    expect(stats.sourceOf("not a url", "a.b")).toBe("");
  });
});

describe("isSecretKey", () => {
  const jwt = (role: string) => `x.${btoa(JSON.stringify({ role })).replace(/=+$/, "")}.y`;
  it("refuses secret and service_role keys", () => {
    expect(stats.isSecretKey("sb_secret_abc")).toBe(true);
    expect(stats.isSecretKey(jwt("service_role"))).toBe(true);
  });
  it("accepts publishable and anon keys", () => {
    expect(stats.isSecretKey("sb_publishable_abc")).toBe(false);
    expect(stats.isSecretKey(jwt("anon"))).toBe(false);
  });
});

describe("visits and plays", () => {
  const sent: { url: string; body: Record<string, unknown>; headers: Record<string, string>; keepalive: boolean }[] = [];
  const listeners: Record<string, (() => void)[]> = {};
  let now = 0;
  let visibility = "visible";
  const store = new Map<string, string>();

  beforeEach(() => {
    sent.length = 0;
    store.clear();
    now = 0;
    visibility = "visible";
    for (const k of Object.keys(listeners)) delete listeners[k];
    const on = (t: string, f: () => void) => (listeners[t] ??= []).push(f);
    const off = (t: string, f: () => void) => { listeners[t] = (listeners[t] ?? []).filter((x) => x !== f); };
    vi.stubGlobal("window", { addEventListener: on, removeEventListener: off });
    vi.stubGlobal("document", { addEventListener: on, removeEventListener: off, get visibilityState() { return visibility; }, referrer: "https://x.com/post" });
    vi.stubGlobal("navigator", { webdriver: false });
    vi.stubGlobal("location", { hostname: "playchain-console.vercel.app", pathname: "/" });
    vi.stubGlobal("performance", { now: () => now });
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string>, keepalive: !!init.keepalive });
      return Promise.resolve(new Response(null, { status: 201 }));
    });
    vi.stubEnv("DEV", false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const fire = (t: string) => (listeners[t] ?? []).slice().forEach((f) => f());

  it("posts add-only rows with the publishable key", () => {
    stats.recordVisit();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://demo.supabase.co/rest/v1/events");
    expect(sent[0].headers.apikey).toBe("sb_publishable_test");
    expect(sent[0].headers.Prefer).toBe("return=minimal");
    expect(sent[0].body).toMatchObject({ kind: "visit", device: "computer", source: "x.com", page: "/" });
    stats.recordVisit();
    expect(sent).toHaveLength(1); // once per tab
  });

  it("counts a play and only the time the tab was showing", () => {
    let best: number | null = null;
    const stop = stats.startPlay("neon-tide", () => best);
    expect(sent.at(-1)!.body).toMatchObject({ kind: "play", game: "neon-tide" });
    now = 30_000;
    visibility = "hidden"; fire("visibilitychange"); // 30 s, sent while the tab hides
    expect(sent.at(-1)!.body).toMatchObject({ kind: "end", game: "neon-tide", seconds: 30 });
    expect(sent.at(-1)!.keepalive).toBe(true);
    now = 600_000; // ten minutes away from the tab: not counted
    visibility = "visible"; fire("visibilitychange");
    now = 645_000;
    best = 1234;
    stop();
    expect(sent.at(-1)!.body).toMatchObject({ kind: "end", seconds: 45, score: 1234 });
    const visit = sent[0].body.visit;
    expect(sent.every((r) => r.body.visit === visit)).toBe(true);
    stop();
    expect(sent.filter((r) => r.body.kind === "end")).toHaveLength(2);
  });

  it("stays off for automated browsers", () => {
    vi.stubGlobal("navigator", { webdriver: true });
    stats.startPlay("neon-tide")();
    expect(sent).toHaveLength(0);
  });
});
