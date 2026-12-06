// /game/<key> for link-preview bots: the normal page, with this game's title, tagline
// and cover in its Open Graph tags (see _lib/og.ts). Any failure serves the page as is.
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { injectPreview, isGameKey, previewFromMeta } from "./_lib/og";

export const config = { runtime: "edge" };

// Where listed games live. Defaults are the live testnet deployment; set PLAYCHAIN_RPC and
// PLAYCHAIN_ARCADE in Vercel's environment variables to point elsewhere (e.g. mainnet).
const RPC = process.env.PLAYCHAIN_RPC || "https://rpc.testnet.chain.robinhood.com";
const ARCADE = (process.env.PLAYCHAIN_ARCADE || "0x9883Ab79132e1f0A29cAaEB434Fa80eA1bfc30B4") as `0x${string}`;

const getGameAbi = [
  {
    type: "function",
    name: "getGame",
    stateMutability: "view",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "developer", type: "address" },
          { name: "listedAt", type: "uint64" },
          { name: "active", type: "bool" },
          { name: "totalVotes", type: "uint256" },
          { name: "metadataURI", type: "string" },
        ],
      },
    ],
  },
] as const;

async function fetchWithin(url: string, init: RequestInit = {}, ms = 3000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** The metadata URL for a key: onchain for ids, the built-in folder for slugs. */
async function metaUrl(key: string, origin: string): Promise<string | null> {
  if (!/^\d+$/.test(key)) return `${origin}/games/${key}/meta.json`;
  const data = encodeFunctionData({ abi: getGameAbi, functionName: "getGame", args: [BigInt(key)] });
  const res = await fetchWithin(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: ARCADE, data }, "latest"] }),
  });
  const body = (await res.json()) as { result?: `0x${string}` };
  if (!body.result || body.result === "0x") return null;
  const game = decodeFunctionResult({ abi: getGameAbi, functionName: "getGame", data: body.result });
  if (!game.active || !/^https:\/\//.test(game.metadataURI)) return null;
  return game.metadataURI;
}

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = url.origin;
  const key = (url.searchParams.get("key") ?? "").toLowerCase();
  const page = await fetchWithin(`${origin}/index.html`, {}, 4000);
  let html = await page.text();
  try {
    if (isGameKey(key)) {
      const metaAt = await metaUrl(key, origin);
      if (metaAt) {
        const res = await fetchWithin(metaAt, { headers: { accept: "application/json" } });
        const text = res.ok ? await res.text() : "";
        if (text && text.length <= 16_384) {
          const preview = previewFromMeta(JSON.parse(text), `${origin}/game/${encodeURIComponent(key)}`);
          if (preview) html = injectPreview(html, preview);
        }
      }
    }
  } catch {
    // keep the default preview
  }
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=600, stale-while-revalidate=86400",
    },
  });
}
