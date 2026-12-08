// The postMessage bridge between a sandboxed game and the console (spec section 11).
// Games never get wallet access. Scores are display only and never go onchain.
//
//   game -> console  { type: "playchain:ready" | "playchain:exit" | "playchain:load" }
//                    { type: "playchain:score", score }       shown in the overlay only
//                    { type: "playchain:save", data }         kept in this browser, per game
//   console -> game  { type: "playchain:pause" | "playchain:resume" }
//                    { type: "playchain:loaded", data }
//                    { type: "playchain:mute", muted }        platform sound toggle

import { consoleConfig } from "../config/console.config";
import { readJson, writeJson } from "../lib/storage";

export type GameMessage =
  | { type: "playchain:ready" }
  | { type: "playchain:exit" }
  | { type: "playchain:load" }
  | { type: "playchain:score"; score: number }
  | { type: "playchain:save"; data: unknown };

/** Validate one message from a game. Anything unexpected is dropped (returns null). */
export function parseGameMessage(raw: unknown): GameMessage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  switch (m.type) {
    case "playchain:ready":
    case "playchain:exit":
    case "playchain:load":
      return { type: m.type };
    case "playchain:score": {
      const s = m.score;
      if (typeof s !== "number" || !Number.isFinite(s) || s < 0 || s > 1e12) return null;
      return { type: "playchain:score", score: Math.floor(s) };
    }
    case "playchain:save": {
      let size = 0;
      try {
        size = new Blob([JSON.stringify(m.data ?? null)]).size;
      } catch {
        return null;
      }
      if (size > consoleConfig.saveMaxBytes) return null;
      return { type: "playchain:save", data: m.data ?? null };
    }
    default:
      return null;
  }
}

const saveKey = (slug: string) => `pcf.save.${slug}`;

export function loadGameSave(slug: string): unknown {
  return readJson<unknown>(saveKey(slug), null);
}

export function storeGameSave(slug: string, data: unknown): boolean {
  return writeJson(saveKey(slug), data);
}

/**
 * Sandbox for games served from PlayChain's own site (/games/...). Never add allow-same-origin here:
 * a same-origin game with allow-scripts could reach into PlayChain and remove its own sandbox.
 */
export const GAME_SANDBOX = "allow-scripts allow-pointer-lock";
/**
 * Sandbox for games on their own website (an allowlisted origin that isn't PlayChain's). There,
 * allow-same-origin only gives the game back its OWN origin, so it can keep saves in its own
 * storage; the browser still keeps it out of PlayChain's pages, storage and wallet, because the
 * origins differ. allow-downloads lets it save a picture (share cards).
 */
export const EXTERNAL_GAME_SANDBOX = "allow-scripts allow-pointer-lock allow-same-origin allow-downloads";

/** The sandbox for a play URL: the external one only when its origin is not one of PlayChain's own. */
export function gameSandbox(playUrl: string, ownOrigins: readonly string[]): string {
  try {
    const origin = new URL(playUrl).origin;
    return origin !== "null" && !ownOrigins.includes(origin) ? EXTERNAL_GAME_SANDBOX : GAME_SANDBOX;
  } catch {
    return GAME_SANDBOX;
  }
}
/**
 * What a game frame may use. No fullscreen: PlayChain makes the whole player fullscreen itself,
 * and a game taking fullscreen on its own would cover the PlayChain button (no way back out).
 */
export const GAME_ALLOW = "gamepad; autoplay";
