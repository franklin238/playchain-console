// Contact & Support: email links to the PlayChain inbox, and an on-site form that adds an
// add-only row to Supabase (support/setup.sql). Nothing is read back; only the owner reads
// messages, signed in to Supabase.

import { consoleConfig } from "../config/console.config";
import { deviceKind, isSecretKey } from "./stats";

export const SUPPORT_EMAIL = consoleConfig.links.supportEmail;

export const TOPICS = [
  { id: "bug", label: "Report a bug", blurb: "Something on PlayChain isn't working right.", subject: "[Bug]" },
  { id: "game", label: "A game isn't working", blurb: "A game won't load, freezes or plays badly.", subject: "[Game problem]" },
  { id: "developer", label: "Developer help", blurb: "Listing a game, getting your website approved, meta.json.", subject: "[Developer]" },
  { id: "wallet", label: "Wallet, vote or tip", blurb: "Connecting, test tokens, a vote or tip that failed.", subject: "[Wallet]" },
  { id: "partner", label: "Partnerships & press", blurb: "Work with PlayChain, write about it, sponsor a tournament.", subject: "[Partnership]" },
  { id: "other", label: "Something else", blurb: "Ideas, feedback, or anything we missed.", subject: "[Hello]" },
] as const;

export type TopicId = (typeof TOPICS)[number]["id"];
export const isTopic = (v: unknown): v is TopicId => TOPICS.some((t) => t.id === v);
export const topicOf = (id: TopicId) => TOPICS.find((t) => t.id === id)!;

/** A mailto: link with the topic in the subject and a short template in the body. */
export function mailtoUrl(topic: TopicId, game?: string): string {
  const t = topicOf(topic);
  const subject = `${t.subject}${game ? ` ${game}` : ""} – PlayChain`;
  const lines = ["Hi PlayChain,", "", "", "---"];
  if (game) lines.push(`Game: ${game}`);
  if (topic === "bug" || topic === "game" || topic === "wallet") {
    lines.push("What happened:", "What I expected:", `Device: ${deviceKind()}`);
  }
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
}

export interface SupportMessage {
  topic: TopicId;
  message: string;
  replyTo?: string;
  game?: string;
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Problems with a message, in plain words; empty when it's fine to send. */
export function checkMessage(m: SupportMessage): string[] {
  const out: string[] = [];
  const text = m.message.trim();
  if (text.length < 10) out.push("Write a little more (at least 10 characters).");
  if (text.length > 2000) out.push("Keep it under 2,000 characters.");
  const r = (m.replyTo ?? "").trim();
  if (r && (r.length > 254 || !EMAIL_RE.test(r))) out.push("That email address doesn't look right.");
  return out;
}

export const formEnabled = (): boolean =>
  !!consoleConfig.statsUrl && !!consoleConfig.statsKey && !isSecretKey(consoleConfig.statsKey);

/** Save a message in Supabase. Throws a plain-words error when it can't. */
export async function sendSupportMessage(m: SupportMessage, page: string): Promise<void> {
  if (!formEnabled()) throw new Error(`The form is offline. Please email ${SUPPORT_EMAIL}.`);
  const problems = checkMessage(m);
  if (problems.length) throw new Error(problems[0]);
  const reply = (m.replyTo ?? "").trim();
  const row = {
    topic: m.topic,
    message: m.message.trim(),
    reply_to: reply || null,
    game: m.game ? m.game.slice(0, 60) : null,
    page: page.slice(0, 100),
    device: deviceKind(),
  };
  let res: Response;
  try {
    res = await fetch(`${consoleConfig.statsUrl}/rest/v1/messages`, {
      method: "POST",
      headers: { apikey: consoleConfig.statsKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(row),
    });
  } catch {
    throw new Error(`Couldn't reach PlayChain. Check your connection, or email ${SUPPORT_EMAIL}.`);
  }
  if (!res.ok) throw new Error(`Your message didn't go through. Please email ${SUPPORT_EMAIL} instead.`);
}
