// Automatic checks a developer runs before asking for their website to be approved: everything
// PlayChain needs from their game, tested from the browser the same way the console uses it.
import { validateMeta, type GameMeta } from "./meta";

export interface Check {
  id: "meta-read" | "meta-valid" | "cover" | "game";
  label: string;
  ok: boolean;
  detail?: string;
}

export interface SiteCheck {
  origin: string | null;
  meta: GameMeta | null;
  checks: Check[];
  ok: boolean;
}

async function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<T>((_, rej) => (t = setTimeout(() => rej(new Error("timed out")), ms)))]);
  } finally {
    clearTimeout(t);
  }
}

function loadImage(src: string, ms = 10_000): Promise<boolean> {
  return within(
    new Promise<boolean>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth > 0);
      img.onerror = () => resolve(false);
      img.referrerPolicy = "no-referrer";
      img.src = src;
    }),
    ms,
  ).catch(() => false);
}

export async function checkSite(metaUrl: string, fetcher: typeof fetch = fetch, imageLoads = loadImage): Promise<SiteCheck> {
  const checks: Check[] = [];
  const url = metaUrl.trim();
  const done = (meta: GameMeta | null, origin: string | null): SiteCheck => ({ origin, meta, checks, ok: checks.every((c) => c.ok) });

  if (!/^https:\/\//.test(url)) {
    checks.push({ id: "meta-read", label: "meta.json link", ok: false, detail: "Use the https:// link to your meta.json." });
    return done(null, null);
  }

  // 1. PlayChain can read meta.json (this is where a missing CORS header shows up).
  let raw: unknown;
  try {
    const res = await within(fetcher(url, { credentials: "omit", referrerPolicy: "no-referrer" }), 10_000);
    if (!res.ok) throw new Error(`your site answered HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > 16_384) throw new Error("it's larger than 16 KB, so it's probably not meta.json");
    raw = JSON.parse(text);
    checks.push({ id: "meta-read", label: "PlayChain can read your meta.json", ok: true });
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    const cors = /failed to fetch|networkerror|load failed/i.test(why);
    checks.push({
      id: "meta-read",
      label: "PlayChain can read your meta.json",
      ok: false,
      detail: cors ? "Your site doesn't allow PlayChain to read it. Add the CORS header (guide, step 2) and redeploy." : `It didn't load: ${why}.`,
    });
    return done(null, null);
  }

  // 2. It's filled in correctly.
  const v = validateMeta(raw);
  checks.push({ id: "meta-valid", label: "meta.json is filled in correctly", ok: v.ok, detail: v.ok ? undefined : v.errors.join(" ") });
  if (!v.ok || !v.meta) return done(null, null);
  const meta = v.meta;
  let origin: string | null = null;
  try {
    origin = new URL(meta.playUrl).origin;
  } catch {
    /* validateMeta already requires a URL */
  }

  // 3. The cover loads, and 4. the game page answers PlayChain.
  const [coverOk, gameOk] = await Promise.all([
    imageLoads(meta.cover),
    within(fetcher(meta.playUrl, { credentials: "omit", referrerPolicy: "no-referrer" }), 12_000)
      .then((r) => r.ok)
      .catch(() => false),
  ]);
  checks.push({ id: "cover", label: "Your cover picture loads", ok: coverOk, detail: coverOk ? undefined : "Check the cover link opens in your browser." });
  checks.push({
    id: "game",
    label: "Your game page answers PlayChain",
    ok: gameOk,
    detail: gameOk ? undefined : "The playUrl didn't load from PlayChain. Check the link, and that your host sends the CORS header (guide, step 2).",
  });
  return done(meta, origin);
}
