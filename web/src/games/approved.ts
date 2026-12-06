// Websites approved in Supabase (site_requests, status 'approved'), added to the play allowlist
// at runtime so a newly approved developer doesn't wait for a redeploy. Only well-formed https
// origins are accepted, whatever the database says.
import { create } from "zustand";
import { rpc, supaEnabled } from "../lib/supa";

const ORIGIN_RE = /^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/;

export const useApprovedSites = create<{ sites: string[]; loaded: boolean }>()(() => ({ sites: [], loaded: !supaEnabled() }));

export async function loadApprovedSites(): Promise<void> {
  if (!supaEnabled()) return useApprovedSites.setState({ loaded: true });
  try {
    const list = await rpc<string[]>("approved_sites");
    const sites = Array.isArray(list) ? list.filter((o) => typeof o === "string" && ORIGIN_RE.test(o)) : [];
    useApprovedSites.setState({ sites, loaded: true });
  } catch {
    useApprovedSites.setState({ loaded: true });
  }
}
