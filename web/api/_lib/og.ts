// Link previews for game pages. X, Telegram, Discord and WhatsApp don't run JavaScript,
// so /game/<key> is served by api/game.ts, which puts each game's own title, tagline
// and cover into the page's Open Graph tags. Everything else about the page is unchanged.

export interface Preview {
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  url: string;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** A preview from a game's meta.json, or null if the metadata is unusable. */
export function previewFromMeta(meta: unknown, url: string): Preview | null {
  if (!meta || typeof meta !== "object") return null;
  const m = meta as Record<string, unknown>;
  const name = typeof m.name === "string" ? m.name.trim() : "";
  const cover = typeof m.cover === "string" ? m.cover.trim() : "";
  if (!name || !/^https:\/\//.test(cover)) return null;
  const tagline = typeof m.tagline === "string" ? m.tagline.trim() : "";
  const description = typeof m.description === "string" ? m.description.trim() : "";
  const dev = m.developer && typeof m.developer === "object" ? (m.developer as Record<string, unknown>).name : null;
  const by = typeof dev === "string" && dev.trim() ? ` by ${dev.trim()}` : "";
  return {
    title: clip(`${name} · PlayChain`, 70),
    description: clip(`${tagline || description}${by ? ` A game${by}.` : ""} Play free on PlayChain and vote with $WIF.`, 200),
    image: cover,
    imageAlt: clip(`${name}, a game on PlayChain`, 120),
    url,
  };
}

/** Replace the page's title and Open Graph / Twitter tags with `p`. */
export function injectPreview(html: string, p: Preview): string {
  const set = (attr: "property" | "name", key: string, value: string) => {
    const re = new RegExp(`<meta ${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" content="[^"]*"\\s*/?>`);
    const tag = `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
    html = re.test(html) ? html.replace(re, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
  };
  set("property", "og:title", p.title);
  set("property", "og:description", p.description);
  set("property", "og:url", p.url);
  set("property", "og:image", p.image);
  set("property", "og:image:alt", p.imageAlt);
  set("name", "twitter:title", p.title);
  set("name", "twitter:description", p.description);
  set("name", "twitter:image", p.image);
  set("name", "description", p.description);
  return html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(p.title)}</title>`);
}

/** Keys look like "3" (an onchain game id) or "neon-tide" (a built-in game's slug). */
export const isGameKey = (k: string) => /^(\d{1,9}|[a-z0-9][a-z0-9-]{1,62})$/.test(k);
