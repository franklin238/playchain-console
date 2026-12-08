import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUILT_IN_PLAY_ORIGINS, LOCAL_SLUGS, validateMeta } from "../../src/games/meta";

// Every game shipped with the site must pass the same validation the console applies,
// or it silently drops off the shelf. A game on its own website (BUILT_IN_PLAY_ORIGINS) ships only
// its meta.json and covers here; it is played from that website.
describe.each(LOCAL_SLUGS)("game %s", (slug) => {
  const dir = new URL(`../../public/games/${slug}/`, import.meta.url);
  const hasMeta = existsSync(new URL("meta.json", dir));
  const playUrl: string = hasMeta ? JSON.parse(readFileSync(new URL("meta.json", dir), "utf8")).playUrl : "";
  const external = (BUILT_IN_PLAY_ORIGINS as readonly string[]).some((o) => playUrl.startsWith(`${o}/`));

  it.skipIf(!hasMeta)("meta.json passes validation", () => {
    const r = validateMeta(JSON.parse(readFileSync(new URL("meta.json", dir), "utf8")));
    expect(r.errors).toEqual([]);
    expect(r.meta?.slug).toBe(slug);
    if (!external) expect(r.meta?.playUrl).toMatch(new RegExp(`/games/${slug}/index\\.html$`));
    expect(r.meta?.cover).toMatch(new RegExp(`/games/${slug}/cover\\.webp$`));
  });

  it.skipIf(!hasMeta)("ships index.html (unless on its own website), a 1280x720 cover.png and a light cover.webp", () => {
    expect(existsSync(new URL("index.html", dir))).toBe(!external);
    const png = readFileSync(new URL("cover.png", dir));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1280, 720]);
    const webp = readFileSync(new URL("cover.webp", dir));
    expect(webp.subarray(0, 4).toString()).toBe("RIFF");
    expect(webp.subarray(8, 12).toString()).toBe("WEBP");
    expect(webp.length).toBeLessThan(200 * 1024); // keeps the shelf fast on phones
  });
});
