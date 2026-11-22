// Play stats in Supabase: one row per visit, one per game started, and "end" rows with the
// minutes played. Rows are add-only (see stats/setup.sql) and hold nothing personal: no
// wallet, no name, no IP, no cookie. The visit id is random and lives only in this tab.
// Off unless VITE_SUPABASE_URL and VITE_SUPABASE_KEY are set; off in local development
// unless VITE_STATS_LOCAL=1; never counts automated browsers.

import { consoleConfig } from "../config/console.config";

export type StatsRow = {
  kind: "visit" | "play" | "end";
  visit: string;
  game?: string;
  seconds?: number;
  score?: number;
  device?: "phone" | "tablet" | "computer";
  source?: string;
  page?: string;
};

const VISIT_KEY = "pc.visit";

export function statsEnabled(): boolean {
  if (!consoleConfig.statsUrl || !consoleConfig.statsKey || isSecretKey(consoleConfig.statsKey)) return false;
  if (typeof window === "undefined" || typeof fetch === "undefined") return false;
  if (navigator.webdriver) return false;
  const local = import.meta.env.DEV || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  return !local || import.meta.env.VITE_STATS_LOCAL === "1";
}

/** A secret key would give the whole world full access to the database: refuse to use one. */
export function isSecretKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return true;
  try {
    const payload = JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload?.role === "service_role";
  } catch {
    return false;
  }
}

export function sendRow(row: StatsRow, keepalive = false): void {
  if (!statsEnabled()) return;
  try {
    void fetch(`${consoleConfig.statsUrl}/rest/v1/events`, {
      method: "POST",
      headers: { apikey: consoleConfig.statsKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
      keepalive,
    }).catch(() => {});
  } catch {
    // stats never get in the way of playing
  }
}

function randomId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** This tab's visit id, and whether it was just made. */
function visitId(): { id: string; fresh: boolean } {
  try {
    const old = sessionStorage.getItem(VISIT_KEY);
    if (old) return { id: old, fresh: false };
    const id = randomId();
    sessionStorage.setItem(VISIT_KEY, id);
    return { id, fresh: true };
  } catch {
    return { id: memoryVisit ??= randomId(), fresh: false };
  }
}
let memoryVisit: string | undefined;

export function deviceKind(): "phone" | "tablet" | "computer" {
  try {
    if (!matchMedia("(pointer: coarse)").matches) return "computer";
    return Math.min(screen.width, screen.height) < 600 ? "phone" : "tablet";
  } catch {
    return "computer";
  }
}

/** The site a visitor came from, as a bare host ("x.com"), or "" for direct visits and our own pages. */
export function sourceOf(referrer: string, ownHost: string): string {
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "");
    if (!host || host === ownHost.replace(/^www\./, "")) return "";
    return host.slice(0, 100);
  } catch {
    return "";
  }
}

let visitSent = false;

/** Count this visit once per tab. */
export function recordVisit(): void {
  if (visitSent || !statsEnabled()) return;
  visitSent = true;
  const { id, fresh } = visitId();
  if (!fresh) return; // a reload in the same tab is the same visit
  sendRow({
    kind: "visit",
    visit: id,
    device: deviceKind(),
    source: sourceOf(document.referrer, location.hostname),
    page: location.pathname.slice(0, 100),
  });
}

/**
 * Count one play of `game` and the time spent on it. Only time with the tab showing counts:
 * hiding the tab sends the minutes so far (so phones that never come back still count).
 * Returns a stop function; `bestScore` is read when the time is sent.
 */
export function startPlay(game: string, bestScore: () => number | null = () => null): () => void {
  if (!statsEnabled() || !game) return () => {};
  const visit = visitId().id;
  sendRow({ kind: "play", visit, game: game.slice(0, 60), device: deviceKind() });

  let since: number | null = document.visibilityState === "hidden" ? null : performance.now();
  let stopped = false;

  const flush = (keepalive: boolean) => {
    if (since == null) return;
    const seconds = Math.min(86_400, Math.round((performance.now() - since) / 1000));
    since = null;
    if (seconds < 1) return;
    const score = bestScore();
    sendRow({ kind: "end", visit, game: game.slice(0, 60), seconds, ...(score != null && score >= 0 ? { score: Math.floor(score) } : {}) }, keepalive);
  };
  const onVisibility = () => {
    if (document.visibilityState === "hidden") flush(true);
    else if (!stopped && since == null) since = performance.now();
  };
  const onPageHide = () => flush(true);
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", onPageHide);

  return () => {
    if (stopped) return;
    stopped = true;
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pagehide", onPageHide);
    flush(false);
  };
}
