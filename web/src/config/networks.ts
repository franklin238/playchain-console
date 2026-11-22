// The chains PlayChain can run on. Public values only: everything here ships in the website bundle.
//
// The primary network is Robinhood Chain (VITE_NETWORK=testnet picks its testnet). Base is a second,
// optional network: it only appears once VITE_BASE_ARCADE_ADDRESS is set. With one network enabled the
// console looks exactly as before; with two, the wallet menu shows a network switch. See BASE.md.

import { base, baseSepolia, robinhood, robinhoodTestnet } from "viem/chains";
import type { Chain } from "viem";

const env = import.meta.env;
type Addr = `0x${string}` | "";
const addr = (v: string | undefined): Addr => (/^0x[0-9a-fA-F]{40}$/.test(v ?? "") ? (v as `0x${string}`) : "");

export type NetworkKey = "robinhood" | "robinhood-testnet" | "base" | "base-sepolia";

export interface NetworkInfo {
  key: NetworkKey;
  chain: Chain;
  testnet: boolean;
  /** Shown in buttons and messages, e.g. "Switch to Base". */
  networkName: string;
  /** Short label for the network switch. */
  shortName: string;
  explorer: string;
  /** Free testnet gas, if the network has an official faucet. */
  gasFaucet: string;
  /** The token people vote with (it must make sense to burn: never a stablecoin). */
  wifAddress: `0x${string}`;
  tokenSymbol: string;
  arcadeAddress: Addr;
  deployBlock: bigint;
  /** Tips: PlayChainTips and the stablecoin it uses. Empty hides tipping. */
  tipsAddress: Addr;
  usdgAddress: Addr;
  tipSymbol: string;
  tipIssuer: string;
  usdgFaucet: string;
  /** Activity feed log query chunk size, in blocks. */
  logChunk: bigint;
}

const rhTestnet = env.VITE_NETWORK === "testnet";

const primary: NetworkInfo = rhTestnet
  ? {
      key: "robinhood-testnet", chain: robinhoodTestnet, testnet: true,
      networkName: "Robinhood Chain Testnet", shortName: "Robinhood",
      explorer: "https://explorer.testnet.chain.robinhood.com",
      gasFaucet: "https://faucet.testnet.chain.robinhood.com",
      wifAddress: (addr(env.VITE_WIF_ADDRESS) || "0x0000000000000000000000000000000000000000") as `0x${string}`,
      tokenSymbol: "WIF",
      arcadeAddress: addr(env.VITE_ARCADE_ADDRESS), deployBlock: BigInt(env.VITE_DEPLOY_BLOCK || "0"),
      tipsAddress: addr(env.VITE_TIPS_ADDRESS),
      usdgAddress: addr(env.VITE_USDG_ADDRESS) || "0x7E955252E15c84f5768B83c41a71F9eba181802F",
      tipSymbol: "USDG", tipIssuer: "Paxos", usdgFaucet: "https://faucet.paxos.com",
      logChunk: 5_000_000n, // ~5 blocks a second, and the RPC serves wide log ranges
    }
  : {
      key: "robinhood", chain: robinhood, testnet: false,
      networkName: "Robinhood Chain", shortName: "Robinhood",
      explorer: "https://robinhoodchain.blockscout.com", gasFaucet: "",
      wifAddress: "0x5173b8eA6923c2d40267890D45C46a3480954773", // $WIF, verified onchain: symbol WIF, 18 decimals
      tokenSymbol: "WIF",
      arcadeAddress: addr(env.VITE_ARCADE_ADDRESS), deployBlock: BigInt(env.VITE_DEPLOY_BLOCK || "0"),
      tipsAddress: addr(env.VITE_TIPS_ADDRESS), usdgAddress: addr(env.VITE_USDG_ADDRESS),
      tipSymbol: "USDG", tipIssuer: "Paxos", usdgFaucet: "",
      logChunk: 10_000n,
    };

/** Base, if configured. VITE_BASE_NETWORK=base-sepolia (default) or base. */
function baseNetwork(): NetworkInfo | null {
  const arcade = addr(env.VITE_BASE_ARCADE_ADDRESS);
  const token = addr(env.VITE_BASE_TOKEN_ADDRESS);
  if (!arcade || !token) return null;
  const sepolia = (env.VITE_BASE_NETWORK || "base-sepolia") !== "base";
  return {
    key: sepolia ? "base-sepolia" : "base", chain: sepolia ? baseSepolia : base, testnet: sepolia,
    networkName: sepolia ? "Base Sepolia" : "Base", shortName: "Base",
    explorer: sepolia ? "https://sepolia.basescan.org" : "https://basescan.org",
    gasFaucet: sepolia ? "https://docs.base.org/base-chain/tools/network-faucets" : "",
    wifAddress: token as `0x${string}`, tokenSymbol: env.VITE_BASE_TOKEN_SYMBOL || "WIF",
    arcadeAddress: arcade, deployBlock: BigInt(env.VITE_BASE_DEPLOY_BLOCK || "0"),
    tipsAddress: addr(env.VITE_BASE_TIPS_ADDRESS), usdgAddress: addr(env.VITE_BASE_TIP_TOKEN_ADDRESS),
    tipSymbol: env.VITE_BASE_TIP_SYMBOL || "USDC", tipIssuer: env.VITE_BASE_TIP_ISSUER || "Circle",
    usdgFaucet: sepolia ? "https://faucet.circle.com" : "",
    logChunk: 50_000n,
  };
}

/** Every network this build can run on, primary first. */
export const NETWORKS: NetworkInfo[] = [primary, baseNetwork()].filter((n): n is NetworkInfo => n !== null);

const STORE_KEY = "pc.network";

/** The network the player picked last time, if it's still enabled; otherwise the primary one. */
function pickActive(): NetworkInfo {
  try {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(STORE_KEY) : null;
    const hit = NETWORKS.find((n) => n.key === saved);
    if (hit) return hit;
  } catch { /* storage blocked: use the primary network */ }
  return primary;
}

export const ACTIVE_NETWORK: NetworkInfo = pickActive();

/** Switch network: remembered in this browser, then the page reloads so every read uses the new chain. */
export function switchNetwork(key: NetworkKey): void {
  if (key === ACTIVE_NETWORK.key || !NETWORKS.some((n) => n.key === key)) return;
  try { localStorage.setItem(STORE_KEY, key); } catch { /* ignore */ }
  location.reload();
}
