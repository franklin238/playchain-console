// PlayChain configuration. Public values only: everything in this file
// ships in the website bundle. Never put a private key or secret here.

import { ACTIVE_NETWORK } from "./networks";

const env = import.meta.env;

function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

// The chain-specific values come from the active network (Robinhood Chain unless Base is enabled
// and picked). See networks.ts.
const net = ACTIVE_NETWORK;

export const consoleConfig = {
  name: "PlayChain",

  testnet: net.testnet,
  chainId: net.chain.id,
  networkName: net.networkName,
  explorer: net.explorer,
  /** Where testers get free testnet ETH for gas. */
  gasFaucet: net.gasFaucet,

  /** The vote token: $WIF on Robinhood Chain (TestWIF on testnet). */
  wifAddress: net.wifAddress,
  /** Its symbol, as shown everywhere in the console ("WIF"). */
  tokenSymbol: net.tokenSymbol,
  burnAddress: "0x000000000000000000000000000000000000dEaD" as `0x${string}`,

  /** PlayChainArcade. Empty: the console runs in demo mode. */
  arcadeAddress: net.arcadeAddress,
  /** PlayChainTips: stablecoin tips to developers. Empty hides tipping. */
  tipsAddress: net.tipsAddress,
  /** The tip stablecoin (Paxos USDG on Robinhood Chain), its symbol, issuer and test faucet. */
  usdgAddress: net.usdgAddress,
  tipSymbol: net.tipSymbol,
  tipIssuer: net.tipIssuer,
  usdgFaucet: net.usdgFaucet,

  /** Block the arcade was deployed in. The activity feed reads logs from here. */
  deployBlock: net.deployBlock,
  /** Extra RPC URL tried before the public ones. */
  rpcUrl: env.VITE_RPC_URL || "",

  /** Production site. Game URLs on this origin are served from the console's own origin. */
  siteOrigin: (env.VITE_SITE_ORIGIN || "https://playchain-console.vercel.app").replace(/\/$/, ""),

  /** Origins games may be played from, besides the console's own origin and siteOrigin. */
  extraPlayOrigins: list(env.VITE_PLAY_ORIGINS),

  /** How many days the Spotlight looks at, today first, to find one with votes. */
  spotlightLookback: 30,
  /** Contract views refresh this often, and after every confirmed transaction. */
  refreshMs: 15_000,
  /** Activity feed log query chunk size, in blocks. */
  logChunk: net.logChunk,

  /** Largest save a game may store through the bridge. */
  saveMaxBytes: 60 * 1024,

  bootDurationMs: 1500,

  links: {
    repo: env.VITE_REPO_URL || "https://github.com/franklin238/playchain-console",
    /** The console owner on X: developers ask here to have their website approved. */
    ownerX: "gamersteeve",
  },
} as const;

export const GENRES = ["Action", "Strategy", "Puzzle", "Story", "Arcade", "Multiplayer", "Other"] as const;
export type Genre = (typeof GENRES)[number];

export const DISCLAIMER =
  "PlayChain is an independent project, not affiliated with, endorsed by, or connected to Robinhood Markets, Inc.";
