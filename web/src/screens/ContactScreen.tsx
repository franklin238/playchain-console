import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { useArcade } from "../arcade/store";
import { Button, Section } from "../components/controls";
import { Footer } from "../components/Footer";
import { Icon } from "../components/Icon";
import { Screen } from "../components/Screen";
import { consoleConfig } from "../config/console.config";
import { checkMessage, formEnabled, isTopic, mailtoUrl, sendSupportMessage, SUPPORT_EMAIL, TOPICS, type TopicId } from "../lib/support";
import { useUi } from "../stores/ui";

function Faq({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-surface/90 px-5 py-4 open:border-line-strong">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">
        {q}
        <span className="text-xl text-muted transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="mt-3 text-muted">{children}</div>
    </details>
  );
}

const field = "mt-1.5 w-full rounded-lg border-2 border-line-strong bg-bg-2 px-3 py-2.5 text-base text-fg placeholder:text-muted";

/** Contact & Support: email PlayChain, or leave a message right here. */
export default function ContactScreen() {
  const [params] = useSearchParams();
  const location = useLocation();
  const toast = useUi((s) => s.toast);
  const games = useArcade((s) => s.games).filter((g) => g.active && g.meta);

  const preTopic = params.get("topic");
  const preGame = params.get("game") ?? "";
  const [topic, setTopic] = useState<TopicId>(isTopic(preTopic) ? preTopic : preGame ? "game" : "bug");
  const [game, setGame] = useState(preGame);
  const [message, setMessage] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [trap, setTrap] = useState(""); // left empty by people; bots fill it
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const gameName = (slug: string) => games.find((g) => g.meta!.slug === slug)?.meta!.name ?? slug;
  const problems = checkMessage({ topic, message, replyTo });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "sending") return;
    if (trap) { setState("sent"); return; }
    if (problems.length) { setError(problems[0]); setState("error"); return; }
    setState("sending");
    setError(null);
    try {
      await sendSupportMessage({ topic, message, replyTo, game: game ? gameName(game) : undefined }, location.pathname);
      setState("sent");
      setMessage("");
      toast({ title: "Message sent", body: replyTo ? "We'll reply by email." : "Thanks, we read every message.", tone: "success" });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setState("error");
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the address is on screen anyway */
    }
  };

  return (
    <Screen
      title="Contact & Support"
      subtitle="Found a bug, stuck on a game, listing your own, or just have an idea? Write to us. A real person reads every message."
    >
      <div className="grid max-w-5xl gap-8">
        <section aria-label="Email PlayChain" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface/90 p-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-text sm:grid"><Icon name="mail" className="size-6" /></span>
            <div>
              <div className="text-sm font-bold uppercase tracking-[0.14em] text-muted">Email PlayChain</div>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-display text-base font-extrabold text-accent-text [overflow-wrap:anywhere] hover:underline min-[400px]:text-lg sm:text-xl">{SUPPORT_EMAIL}</a>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button icon="copy" onClick={() => void copy()}>{copied ? "Copied" : "Copy address"}</Button>
            <a href={mailtoUrl(topic, game ? gameName(game) : undefined)} className="inline-flex items-center gap-2.5 rounded-lg border-2 border-transparent bg-accent px-4 py-2 font-bold uppercase tracking-wide text-on-accent hover:bg-accent-hover sm:px-5 sm:py-2.5">
              <Icon name="send" className="size-[1.2em]" /> Open email
            </a>
          </div>
        </section>

        <Section title="What's it about?">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOPICS.map((t) => (
              <a
                key={t.id}
                href={mailtoUrl(t.id)}
                onClick={(e) => {
                  if (!formEnabled()) return; // no form: let the email app open
                  e.preventDefault();
                  setTopic(t.id);
                  document.getElementById("contact-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
                  window.setTimeout(() => document.getElementById("contact-message")?.focus(), 350);
                }}
                className={`rounded-2xl border bg-surface/90 p-4 transition-colors hover:border-line-strong ${topic === t.id ? "border-accent" : "border-line"}`}
              >
                <div className="font-display text-lg font-extrabold">{t.label}</div>
                <div className="text-sm text-muted">{t.blurb}</div>
              </a>
            ))}
          </div>
        </Section>

        {formEnabled() && (
          <Section title="Send a message">
            <form id="contact-form" onSubmit={(e) => void submit(e)} className="grid max-w-2xl gap-4 rounded-2xl border border-line bg-surface/90 p-5" noValidate>
              {state === "sent" ? (
                <div role="status" className="grid gap-3">
                  <p className="font-display text-xl font-extrabold text-ok">Thanks, your message is in.</p>
                  <p className="text-muted">
                    {replyTo ? `We'll answer at ${replyTo.trim()}.` : "You didn't leave an email, so we can't reply directly, but we read everything."} For anything urgent,
                    email <a className="font-bold text-accent-text" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
                  </p>
                  <div><Button onClick={() => setState("idle")}>Send another</Button></div>
                </div>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="font-semibold">Topic</span>
                      <select value={topic} onChange={(e) => setTopic(e.target.value as TopicId)} className={field}>
                        {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-semibold">Game</span> <span className="text-sm text-muted">optional</span>
                      <select value={game} onChange={(e) => setGame(e.target.value)} className={field}>
                        <option value="">Not about one game</option>
                        {games.map((g) => <option key={g.key} value={g.meta!.slug}>{g.meta!.name}</option>)}
                      </select>
                    </label>
                  </div>
                  <label className="block">
                    <span className="font-semibold">Message</span>
                    <textarea
                      id="contact-message"
                      rows={6}
                      value={message}
                      maxLength={2000}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={topic === "game" || topic === "bug" ? "What happened, and what did you expect? Which device and browser?" : "How can we help?"}
                      className={field}
                    />
                    <span className="mt-1 block text-right text-xs text-muted tabular-nums">{message.trim().length} / 2000</span>
                  </label>
                  <label className="block">
                    <span className="font-semibold">Your email</span> <span className="text-sm text-muted">optional, only if you'd like a reply</span>
                    <input type="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} maxLength={254} autoComplete="email" placeholder="you@example.com" className={field} />
                  </label>
                  <label className="hidden" aria-hidden="true">
                    Leave this empty <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
                  </label>
                  {state === "error" && error && <p role="alert" className="text-danger">{error}</p>}
                  <div className="flex flex-wrap items-center gap-3">
                    <Button type="submit" variant="primary" icon="send" disabled={state === "sending"}>
                      {state === "sending" ? "Sending…" : "Send message"}
                    </Button>
                    <span className="text-sm text-muted">Never include a password, seed phrase or private key.</span>
                  </div>
                  <p className="text-xs text-muted">
                    Your message, the topic and game, your device type (phone, tablet or computer) and, if you give it, your email are stored privately for
                    PlayChain's team to read and answer. Nothing else is collected.
                  </p>
                </>
              )}
            </form>
          </Section>
        )}

        <Section title="Quick answers">
          <div className="grid max-w-3xl gap-2">
            <Faq q="A game won't load or is stuck on a black screen.">
              Tap <b>Retry</b> on the "Still loading?" bar, or reload the page. Games need a modern browser (Chrome, Edge, Safari or Firefox) and some need WebGL
              turned on. Still stuck? Send a message with the game and your device.
            </Faq>
            <Faq q="How do I get test $WIF and test ETH?">
              {consoleConfig.testnet ? (
                <>Open the wallet panel and use the faucet buttons: test $WIF from PlayChain every hour, and test ETH for fees from the{" "}
                <a className="font-bold text-accent-text" href={consoleConfig.gasFaucet} target="_blank" rel="noreferrer">Robinhood Chain faucet</a>.</>
              ) : (
                "PlayChain runs on Robinhood Chain mainnet. You need real $WIF to vote, and a little ETH on Robinhood Chain for fees."
              )}
            </Faq>
            <Faq q="My vote or tip failed.">
              Check that your wallet is on {consoleConfig.networkName}, that you have enough $WIF (or USDG) and a little ETH for fees, then try again. If it keeps
              failing, send us the transaction link from your wallet.
            </Faq>
            <Faq q="How do I put my game on PlayChain?">
              Follow the <Link to="/developers/guide" className="font-bold text-accent-text">step-by-step developer guide</Link>: host your web game, add a
              meta.json, ask for your website to be approved, then list it.
            </Faq>
            <Faq q="Will PlayChain ever ask for my seed phrase or private key?">
              <b>Never.</b> No one from PlayChain will ever ask for your seed phrase, private key or wallet password, by email, X or anywhere else. Anyone who asks is
              trying to steal from you.
            </Faq>
          </div>
        </Section>
      </div>
      <Footer />
    </Screen>
  );
}
