import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/config/console.config", () => ({
  consoleConfig: {
    statsUrl: "https://demo.supabase.co",
    statsKey: "sb_publishable_test",
    links: { supportEmail: "playchainconsole@gmail.com" },
  },
}));

const support = await import("../../src/lib/support");

describe("mailtoUrl", () => {
  it("addresses PlayChain with the topic and game in the subject", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const url = support.mailtoUrl("game", "Neon Tide");
    expect(url.startsWith("mailto:playchainconsole@gmail.com?subject=")).toBe(true);
    const q = new URLSearchParams(url.split("?")[1]);
    expect(q.get("subject")).toBe("[Game problem] Neon Tide – PlayChain");
    expect(q.get("body")).toContain("Game: Neon Tide");
    expect(q.get("body")).toContain("What happened:");
    vi.unstubAllGlobals();
  });
  it("keeps the body short for partnerships", () => {
    const q = new URLSearchParams(support.mailtoUrl("partner").split("?")[1]);
    expect(q.get("subject")).toBe("[Partnership] – PlayChain");
    expect(q.get("body")).not.toContain("What happened");
  });
});

describe("checkMessage", () => {
  it("needs a real message and a valid optional email", () => {
    expect(support.checkMessage({ topic: "bug", message: "short" })).toHaveLength(1);
    expect(support.checkMessage({ topic: "bug", message: "x".repeat(2001) })).toHaveLength(1);
    expect(support.checkMessage({ topic: "bug", message: "The vote button does nothing." })).toEqual([]);
    expect(support.checkMessage({ topic: "bug", message: "The vote button does nothing.", replyTo: "nope" })).toHaveLength(1);
    expect(support.checkMessage({ topic: "bug", message: "The vote button does nothing.", replyTo: "ada@example.com" })).toEqual([]);
  });
  it("knows its topics", () => {
    expect(support.isTopic("wallet")).toBe(true);
    expect(support.isTopic("spam")).toBe(false);
  });
});

describe("sendSupportMessage", () => {
  const calls: { url: string; init: RequestInit }[] = [];
  let status = 201;
  beforeEach(() => {
    calls.length = 0;
    status = 201;
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response(null, { status }));
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("adds one add-only row with the publishable key", async () => {
    await support.sendSupportMessage({ topic: "game", message: "  Neon Tide stays black on my phone.  ", replyTo: "ada@example.com", game: "Neon Tide" }, "/contact");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://demo.supabase.co/rest/v1/messages");
    const h = calls[0].init.headers as Record<string, string>;
    expect(h.apikey).toBe("sb_publishable_test");
    expect(h.Prefer).toBe("return=minimal");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      topic: "game", message: "Neon Tide stays black on my phone.", reply_to: "ada@example.com", game: "Neon Tide", page: "/contact", device: "computer",
    });
  });

  it("sends no email field when none is given, and refuses bad input before sending", async () => {
    await support.sendSupportMessage({ topic: "other", message: "Love the Spotlight idea!" }, "/contact");
    expect(JSON.parse(String(calls[0].init.body)).reply_to).toBeNull();
    await expect(support.sendSupportMessage({ topic: "bug", message: "hi" }, "/contact")).rejects.toThrow(/at least 10/);
    expect(calls).toHaveLength(1);
  });

  it("explains a failed save in plain words", async () => {
    status = 401;
    await expect(support.sendSupportMessage({ topic: "bug", message: "Something broke here." }, "/contact")).rejects.toThrow(/playchainconsole@gmail.com/);
  });
});
