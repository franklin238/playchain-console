import { useEffect, useState } from "react";
import { Link } from "react-router";
import { consoleConfig } from "../config/console.config";
import { loadApprovedSites } from "../games/approved";
import { playOrigins } from "../games/meta";
import { checkSite, type SiteCheck } from "../games/siteCheck";
import { insert, rpc } from "../lib/supa";
import { Button } from "./controls";
import { Icon } from "./Icon";

type Status = "approved" | "pending" | "rejected" | "none";

function xRequestUrl(site: string, game?: string): string {
  const text = `@${consoleConfig.links.ownerX} Please approve my website for PlayChain so I can list ${game ? `"${game}"` : "my game"}: ${site}`;
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
}

/** Self-serve website approval: check the game automatically, then send the request. */
export function ApprovalCheck() {
  const [metaUrl, setMetaUrl] = useState("");
  const [result, setResult] = useState<SiteCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [contact, setContact] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const origin = result?.origin ?? null;
  const builtIn = origin ? playOrigins().includes(origin) : false;

  useEffect(() => {
    if (!origin) return setStatus(null);
    if (builtIn) return setStatus("approved");
    rpc<Status>("site_status", { site: origin }).then(setStatus).catch(() => setStatus("none"));
  }, [origin, builtIn]);

  const run = async () => {
    setChecking(true);
    setError(null);
    setResult(null);
    try {
      setResult(await checkSite(metaUrl));
    } finally {
      setChecking(false);
    }
  };

  const request = async () => {
    if (!result?.ok || !origin) return;
    setSending(true);
    setError(null);
    try {
      await insert("site_requests", {
        origin,
        meta_url: metaUrl.trim(),
        game_name: result.meta?.name.slice(0, 60) ?? null,
        contact: contact.trim().slice(0, 120) || null,
        checks: Object.fromEntries(result.checks.map((c) => [c.id, c.ok])),
      });
      setStatus("pending");
    } catch {
      setError(`That didn't go through. Try again, or email ${consoleConfig.links.supportEmail}.`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <p className="text-sm text-muted">
        To keep players safe, PlayChain only runs games from approved websites. Paste your game's meta.json link: PlayChain checks everything it needs, then
        you send the request in one click. New to this? Follow the <Link to="/developers/guide" className="font-bold text-accent-text">step-by-step guide</Link>.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={metaUrl}
          onChange={(e) => { setMetaUrl(e.target.value); setResult(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void run(); } }}
          enterKeyHint="go"
          placeholder="https://your-site.com/meta.json"
          aria-label="Your game's meta.json link"
          className="min-w-0 flex-1 rounded-xl border border-line-strong bg-bg-2 px-4 py-2.5 font-mono text-sm outline-none focus:border-accent"
        />
        <Button variant="primary" disabled={checking || !metaUrl.trim()} onClick={() => void run()}>
          {checking ? "Checking…" : "Check my game"}
        </Button>
      </div>

      {result && (
        <ul className="grid gap-2" aria-label="Check results">
          {result.checks.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full ${c.ok ? "bg-ok text-black" : "bg-danger text-white"}`}>
                <Icon name={c.ok ? "check" : "x"} className="size-3.5" />
              </span>
              <span>
                <span className="font-semibold">{c.label}</span>
                {c.detail && <span className="block text-sm text-muted">{c.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {result?.ok && origin && (
        <div className="rounded-lg border border-line bg-bg-2 p-3">
          {status === "approved" ? (
            <p className="text-ok"><b>{origin}</b> is approved. You can list {result.meta?.name ?? "your game"} below.</p>
          ) : status === "pending" ? (
            <p><b>Request sent for {origin}.</b> <span className="text-muted">It's usually approved within a day; this page updates once it is. Questions? <Link className="font-bold text-accent-text" to="/contact?topic=developer">Contact us</Link>.</span></p>
          ) : (
            <div className="flex flex-col gap-2">
              {status === "rejected" && <p className="text-warn">An earlier request for {origin} wasn't approved. Send a new one once you've fixed the problem, or <Link className="font-bold underline" to="/contact?topic=developer">ask why</Link>.</p>}
              <p className="text-sm">Everything checks out. Send <b>{origin}</b> for approval:</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  maxLength={120}
                  placeholder="Your X handle or email (optional, for questions)"
                  aria-label="How to reach you (optional)"
                  className="min-w-0 flex-1 rounded-xl border border-line-strong bg-surface px-4 py-2.5 text-sm outline-none focus:border-accent"
                />
                <Button variant="primary" icon="send" disabled={sending} onClick={() => void request()}>{sending ? "Sending…" : "Request approval"}</Button>
              </div>
            </div>
          )}
          {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
          {status !== "approved" && (
            <p className="mt-2 text-xs text-muted">
              Prefer X? <a className="underline" href={xRequestUrl(origin, result.meta?.name)} target="_blank" rel="noreferrer">Ask @{consoleConfig.links.ownerX}</a> instead.
              {status === "pending" && <> <button type="button" className="underline" onClick={() => void loadApprovedSites().then(() => rpc<Status>("site_status", { site: origin }).then(setStatus))}>Check again</button></>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
