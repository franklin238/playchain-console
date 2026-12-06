// Tiny Supabase client for PlayChain's public features (stats/features.sql): call a read-only
// function, or add a row to an add-only table. Uses the publishable key; never a secret one.
import { consoleConfig } from "../config/console.config";
import { isSecretKey } from "./stats";

export const supaEnabled = (): boolean =>
  !!consoleConfig.statsUrl && !!consoleConfig.statsKey && !isSecretKey(consoleConfig.statsKey);

const headers = () => ({ apikey: consoleConfig.statsKey, "Content-Type": "application/json" });

/** Call a public SQL function. Throws on any failure. */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supaEnabled()) throw new Error("not configured");
  const res = await fetch(`${consoleConfig.statsUrl}/rest/v1/rpc/${fn}`, { method: "POST", headers: headers(), body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Add one row. Resolves "ok", "duplicate" (a unique rule said no), or throws. */
export async function insert(table: string, row: Record<string, unknown>): Promise<"ok" | "duplicate"> {
  if (!supaEnabled()) throw new Error("not configured");
  const res = await fetch(`${consoleConfig.statsUrl}/rest/v1/${table}`, {
    method: "POST",
    headers: { ...headers(), Prefer: "return=minimal" },
    body: JSON.stringify(row),
  });
  if (res.status === 409) return "duplicate";
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
  return "ok";
}
