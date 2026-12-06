import { describe, expect, it } from "vitest";
import { checkSite } from "../../src/games/siteCheck";

const META = {
  name: "Moon Hopper",
  slug: "moon-hopper",
  description: "A one-button space platformer.",
  genre: "Arcade",
  developer: { name: "Ada" },
  cover: "https://moonhopper.vercel.app/cover.png",
  playUrl: "https://moonhopper.vercel.app/play/index.html",
  version: "1.0.0",
};

const fetcher = (routes: Record<string, () => Response | Promise<Response>>) =>
  (async (url: string) => {
    const r = routes[url];
    if (!r) throw new TypeError("Failed to fetch");
    return r();
  }) as unknown as typeof fetch;

describe("checkSite", () => {
  it("passes a well-set-up game and reports its website", async () => {
    const r = await checkSite(
      "https://moonhopper.vercel.app/meta.json",
      fetcher({
        "https://moonhopper.vercel.app/meta.json": () => new Response(JSON.stringify(META)),
        "https://moonhopper.vercel.app/play/index.html": () => new Response("<html></html>"),
      }),
      async () => true,
    );
    expect(r.ok).toBe(true);
    expect(r.origin).toBe("https://moonhopper.vercel.app");
    expect(r.checks.map((c) => c.id)).toEqual(["meta-read", "meta-valid", "cover", "game"]);
  });

  it("explains a missing CORS header", async () => {
    const r = await checkSite("https://moonhopper.vercel.app/meta.json", fetcher({}), async () => true);
    expect(r.ok).toBe(false);
    expect(r.checks[0].detail).toMatch(/CORS header/);
  });

  it("names the meta.json fields to fix", async () => {
    const r = await checkSite(
      "https://moonhopper.vercel.app/meta.json",
      fetcher({ "https://moonhopper.vercel.app/meta.json": () => new Response(JSON.stringify({ ...META, slug: "Moon Hopper!" })) }),
      async () => true,
    );
    expect(r.ok).toBe(false);
    expect(r.checks[1]).toMatchObject({ id: "meta-valid", ok: false });
    expect(r.checks[1].detail).toMatch(/slug/);
  });

  it("flags a broken cover and an unreachable game page", async () => {
    const r = await checkSite(
      "https://moonhopper.vercel.app/meta.json",
      fetcher({ "https://moonhopper.vercel.app/meta.json": () => new Response(JSON.stringify(META)) }),
      async () => false,
    );
    expect(r.ok).toBe(false);
    expect(r.checks.filter((c) => !c.ok).map((c) => c.id)).toEqual(["cover", "game"]);
  });

  it("refuses non-https links and pages that aren't meta.json", async () => {
    expect((await checkSite("http://x.com/meta.json")).ok).toBe(false);
    const big = await checkSite(
      "https://moonhopper.vercel.app/meta.json",
      fetcher({ "https://moonhopper.vercel.app/meta.json": () => new Response("x".repeat(20_000)) }),
      async () => true,
    );
    expect(big.checks[0].detail).toMatch(/16 KB/);
  });
});
