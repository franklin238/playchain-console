import { readFileSync } from "node:fs";
import { encodeAbiParameters } from "viem";
import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/game";
import { escapeHtml, injectPreview, isGameKey, previewFromMeta } from "../../api/_lib/og";

const INDEX = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const META = {
  name: "Moon Hopper",
  tagline: "Hop crater to crater.",
  description: "A one-button platformer.",
  developer: { name: "Ada" },
  cover: "https://moonhopper.vercel.app/cover.png",
};

describe("link previews", () => {
  it("builds a preview from meta.json", () => {
    const p = previewFromMeta(META, "https://x.test/game/5")!;
    expect(p.title).toBe("Moon Hopper · PlayChain");
    expect(p.description).toBe("Hop crater to crater. A game by Ada. Play free on PlayChain and vote with $WIF.");
    expect(p.image).toBe(META.cover);
  });
  it("refuses metadata without a name or an https cover", () => {
    expect(previewFromMeta({ ...META, cover: "http://x/c.png" }, "u")).toBeNull();
    expect(previewFromMeta({ cover: META.cover }, "u")).toBeNull();
    expect(previewFromMeta("nope", "u")).toBeNull();
  });
  it("replaces every preview tag and escapes HTML", () => {
    const html = injectPreview(INDEX, { title: 'Evil "game" <script>', description: "d & d", image: "https://i/c.png", imageAlt: "alt", url: "https://x/game/1" });
    expect(html).toContain('<meta property="og:title" content="Evil &quot;game&quot; &lt;script&gt;" />');
    expect(html).toContain('<meta name="twitter:image" content="https://i/c.png" />');
    expect(html).toContain('<meta property="og:url" content="https://x/game/1" />');
    expect(html).toContain("<title>Evil &quot;game&quot; &lt;script&gt;</title>");
    expect(html).not.toContain("<script>\"");
    expect(html.match(/og:title/g)).toHaveLength(1);
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
  it("accepts ids and slugs only", () => {
    expect(isGameKey("3")).toBe(true);
    expect(isGameKey("neon-tide")).toBe(true);
    expect(isGameKey("../etc")).toBe(false);
    expect(isGameKey("<x>")).toBe(false);
  });
});

describe("api/game", () => {
  afterEach(() => vi.unstubAllGlobals());

  const gameResult = (uri: string, active = true) =>
    encodeAbiParameters(
      [{ type: "tuple", components: [{ type: "address" }, { type: "uint64" }, { type: "bool" }, { type: "uint256" }, { type: "string" }] }],
      [["0x3b4982d0C853D525C5B99a280b4e417Db89752CE", 1n, active, 0n, uri]],
    );

  function stub(rpcResult: string, meta: unknown = META) {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/index.html")) return new Response(INDEX);
      if (url.includes("rpc")) return new Response(JSON.stringify({ result: rpcResult }));
      return new Response(JSON.stringify(meta));
    });
  }

  it("serves a listed game's preview", async () => {
    stub(gameResult("https://moonhopper.vercel.app/meta.json"));
    const res = await handler(new Request("https://playchain.test/api/game?key=5"));
    const html = await res.text();
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(html).toContain('content="Moon Hopper · PlayChain"');
    expect(html).toContain('<meta property="og:url" content="https://playchain.test/game/5" />');
    expect(html).toContain('<div id="root">');
  });

  it("keeps the default preview for hidden games and bad keys", async () => {
    stub(gameResult("https://moonhopper.vercel.app/meta.json", false));
    expect(await (await handler(new Request("https://p.test/api/game?key=5"))).text()).toBe(INDEX);
    stub("0x");
    expect(await (await handler(new Request("https://p.test/api/game?key=%3Cx%3E"))).text()).toBe(INDEX);
  });

  it("falls back to the plain page when anything fails", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/index.html")) return new Response(INDEX);
      throw new Error("network down");
    });
    expect(await (await handler(new Request("https://p.test/api/game?key=2"))).text()).toBe(INDEX);
  });
});
