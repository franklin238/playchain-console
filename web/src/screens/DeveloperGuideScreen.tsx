import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useArcade } from "../arcade/store";
import { Footer } from "../components/Footer";
import { Icon, type IconName } from "../components/Icon";
import { Screen } from "../components/Screen";
import { consoleConfig, GENRES } from "../config/console.config";
import { formatWif } from "../web3/tokens";

// The step-by-step guide for developers: real screenshots of PlayChain (public/guide/),
// small drawn diagrams, and one worked example, "Moon Hopper" by Ada.

const SITE = "https://moonhopper.vercel.app";

const META_EXAMPLE = `{
  "name": "Moon Hopper",
  "slug": "moon-hopper",
  "tagline": "Hop crater to crater before the oxygen runs out.",
  "description": "A one-button space platformer. Time your hops, grab oxygen tanks and reach the landing pad. New level every day.",
  "genre": "Arcade",
  "developer": { "name": "Ada", "x": "adamakesgames" },
  "cover": "${SITE}/cover.png",
  "playUrl": "${SITE}/play/index.html",
  "controls": "Space or tap to hop, arrows to steer",
  "version": "1.0.0",
  "orientation": "landscape"
}`;

const BRIDGE_EXAMPLE = `// 1. Tell PlayChain your game has loaded (hides the "Still loading?" bar).
parent.postMessage({ type: "playchain:ready" }, "*");

// 2. Report a score when a run ends. It shows in PlayChain's high scores.
parent.postMessage({ type: "playchain:score", score: 1200 }, "*");

// 3. Save progress (JSON, up to 60 KB) and ask for it back when the game starts.
parent.postMessage({ type: "playchain:save", data: { level: 3, coins: 120 } }, "*");
parent.postMessage({ type: "playchain:load" }, "*");

// 4. Listen to PlayChain: your saved data, pause/resume, and the mute button.
window.addEventListener("message", (e) => {
  const m = e.data || {};
  if (m.type === "playchain:loaded") restoreProgress(m.data); // null on the first play
  if (m.type === "playchain:pause") pauseGame();
  if (m.type === "playchain:resume") resumeGame();
  if (m.type === "playchain:mute") setMuted(m.muted);
});

// 5. Your own "Quit" button can send the player back to PlayChain.
parent.postMessage({ type: "playchain:exit" }, "*");`;

const VERCEL_HEADERS = `{
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "Access-Control-Allow-Origin", "value": "*" }
      ]
    }
  ]
}`;

const NETLIFY_HEADERS = `/*
  Access-Control-Allow-Origin: *`;

const SAFE_STORAGE = `// Inside PlayChain, localStorage is blocked: reading it throws an error.
// Wrap it, and use the PlayChain save messages instead.
function safeLoad(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}`;

// ---------- building blocks ----------

function Code({ children, label }: { children: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative overflow-hidden rounded-xl border border-line bg-bg-2">
      <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-muted">
        <span>{label ?? "Code"}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(children).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            });
          }}
          className="rounded-md px-2 py-1 text-fg/80 hover:bg-surface-2 hover:text-fg"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[0.85rem] leading-relaxed"><code>{children}</code></pre>
    </div>
  );
}

function Figure({ src, alt, caption }: { src: string; alt: string; caption: ReactNode }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-bg-2">
      <img src={src} alt={alt} loading="lazy" className="block w-full" />
      <figcaption className="border-t border-line px-4 py-2.5 text-sm text-muted">{caption}</figcaption>
    </figure>
  );
}

function Note({ tone = "tip", title, children }: { tone?: "tip" | "warn"; title: string; children: ReactNode }) {
  const style = tone === "warn" ? "border-warn/40 bg-warn/10" : "border-accent/35 bg-accent/10";
  return (
    <div className={`rounded-xl border px-4 py-3 ${style}`}>
      <div className={`mb-0.5 font-bold ${tone === "warn" ? "text-warn" : "text-accent-text"}`}>{title}</div>
      <div className="text-fg/85">{children}</div>
    </div>
  );
}

function Step({ n, id, title, time, children }: { n: number; id: string; title: string; time?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-line pt-8 sm:scroll-mt-40">
      <div className="mb-4 flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent font-display text-lg font-extrabold text-on-accent">{n}</span>
        <div>
          <h2 className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">{title}</h2>
          {time && <p className="text-sm text-muted">{time}</p>}
        </div>
      </div>
      <div className="grid min-w-0 gap-4 sm:pl-15 [&>*]:min-w-0">{children}</div>
    </section>
  );
}

function Example({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-teal/35 bg-teal/10 px-4 py-3">
      <div className="mb-0.5 font-bold text-teal">Example: Moon Hopper</div>
      <div className="text-fg/85 [&_code]:[overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

// ---------- drawn diagrams ----------

const FLOW: { icon: IconName; label: string; id: string }[] = [
  { icon: "gamepad", label: "Build", id: "build" },
  { icon: "upload", label: "Host", id: "host" },
  { icon: "image", label: "Cover", id: "cover" },
  { icon: "pen", label: "meta.json", id: "meta" },
  { icon: "shieldCheck", label: "Approval", id: "approval" },
  { icon: "wallet", label: "Wallet", id: "wallet" },
  { icon: "check", label: "List", id: "list" },
  { icon: "trophy", label: "Earn", id: "earn" },
];

function FlowDiagram() {
  return (
    <ol className="grid grid-cols-4 gap-2 sm:grid-cols-8" aria-label="The steps at a glance">
      {FLOW.map((f, i) => (
        <li key={f.id} className="relative">
          <a href={`#${f.id}`} className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-surface/90 px-1 py-3 text-center hover:border-accent">
            <span className="grid size-10 place-items-center rounded-full bg-accent/15 text-accent-text"><Icon name={f.icon} className="size-5" /></span>
            <span className="text-xs font-bold leading-tight sm:text-sm">{i + 1}. {f.label}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

function FolderTree() {
  const rows: [string, string, string][] = [
    ["moonhopper.vercel.app/", "", "your website"],
    ["├─ meta.json", "pl-3", "the game's info card (step 4)"],
    ["├─ cover.png", "pl-3", "1280 × 720 picture (step 3)"],
    ["├─ vercel.json", "pl-3", "lets PlayChain read your files"],
    ["└─ play/", "pl-3", "your game build"],
    ["   ├─ index.html", "pl-8", "the playUrl"],
    ["   ├─ game.js", "pl-8", ""],
    ["   └─ assets/ …", "pl-8", ""],
  ];
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-bg-2 p-4 font-mono text-sm">
      {rows.map(([name, pad, note]) => (
        <div key={name} className="flex gap-6 whitespace-pre">
          <span className={`min-w-[13rem] ${pad} text-fg`}>{name}</span>
          <span className="text-muted">{note}</span>
        </div>
      ))}
    </div>
  );
}

function CoverMock() {
  return (
    <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr]">
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-xl border border-line bg-[radial-gradient(circle_at_70%_30%,#3a3f6b,#0c0d1a_70%)]">
        <div className="absolute left-[18%] top-[22%] size-16 rounded-full bg-[#d8dbe8] shadow-[0_0_40px_#c7cbe0] sm:size-24" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[#2a2d40]" />
        <div className="relative font-display text-2xl font-extrabold tracking-tight text-white drop-shadow sm:text-4xl">MOON HOPPER</div>
        <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[0.7rem] text-white">1280 × 720</span>
      </div>
      <ul className="grid content-start gap-2 text-sm">
        <li><b>Size:</b> 1280 × 720 pixels (16:9). Bigger is fine if it's 16:9.</li>
        <li><b>File:</b> PNG, JPG or WebP, ideally under 500 KB.</li>
        <li><b>Big, clear title:</b> the tile is small on phones, so make the name readable.</li>
        <li><b>Show the game:</b> real gameplay or key art, not just a logo.</li>
      </ul>
    </div>
  );
}

function WalletMock({ fee }: { fee: string }) {
  const card = (title: string, line: string, note: string) => (
    <div className="rounded-xl border border-line bg-bg-2 p-4">
      <div className="mb-2 flex items-center gap-2 text-sm text-muted"><Icon name="wallet" className="size-4" /> Your wallet asks</div>
      <div className="font-display text-lg font-extrabold">{title}</div>
      <div className="font-mono text-sm text-fg/85">{line}</div>
      <div className="mt-2 text-sm text-muted">{note}</div>
      <div className="mt-3 flex gap-2"><span className="rounded-lg border border-line-strong px-3 py-1 text-sm">Reject</span><span className="rounded-lg bg-accent px-3 py-1 text-sm font-bold text-on-accent">Confirm</span></div>
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {card("1 · Spending cap", `Allow PlayChain to use ${fee}`, "Exactly the listing fee, never more.")}
      {card("2 · List the game", "listGame(meta.json URL)", "Burns the fee and gives your game its id.")}
    </div>
  );
}

function SplitBar({ dev, burn, tre }: { dev: number; burn: number; tre: number }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface/90 p-4">
      <div className="mb-2 text-sm text-muted">A player votes 300 WIF for Moon Hopper:</div>
      <div className="flex h-10 overflow-hidden rounded-lg text-sm font-bold" role="img" aria-label={`${dev}% to the developer, ${burn}% burned, ${tre}% to the treasury`}>
        <div className="grid place-items-center bg-accent text-on-accent" style={{ width: `${dev}%` }}>Ada +{(300 * dev) / 100}</div>
        <div className="grid place-items-center bg-accent-2 text-black" style={{ width: `${burn}%` }}>burn {(300 * burn) / 100}</div>
        <div className="grid place-items-center bg-teal text-black" style={{ width: `${tre}%` }}>{(300 * tre) / 100}</div>
      </div>
      <div className="mt-2 text-sm text-muted">{dev}% to the developer · {burn}% burned forever · {tre}% to the PlayChain treasury. Paid in the same transaction, straight to Ada's wallet.</div>
    </div>
  );
}

function Rules() {
  const ok = ["Canvas or WebGL games (Phaser, Godot, Unity WebGL, Construct, PixiJS, plain JavaScript)", "Keyboard, mouse, touch and gamepads", "Sound and music (after the first tap or key)", "Pointer lock, for mouse-look games"];
  const no = ["localStorage, cookies and IndexedDB: use PlayChain's save messages", "Going fullscreen by itself: PlayChain's fullscreen button does it", "Opening pop-ups or new tabs", "Asking players to connect a wallet inside the game"];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-ok/35 bg-ok/10 p-4">
        <div className="mb-2 font-bold text-ok">Works inside PlayChain</div>
        <ul className="grid gap-1.5 text-sm">{ok.map((t) => <li key={t} className="flex gap-2"><Icon name="check" className="mt-0.5 size-4 shrink-0 text-ok" />{t}</li>)}</ul>
      </div>
      <div className="rounded-xl border border-danger/35 bg-danger/10 p-4">
        <div className="mb-2 font-bold text-danger">Blocked, for players' safety</div>
        <ul className="grid gap-1.5 text-sm">{no.map((t) => <li key={t} className="flex gap-2"><Icon name="x" className="mt-0.5 size-4 shrink-0 text-danger" />{t}</li>)}</ul>
      </div>
    </div>
  );
}

const FIELDS: [string, string, string][] = [
  ["name", "Yes", "Up to 60 characters"],
  ["slug", "Yes", "2–63 lowercase letters, numbers and dashes, e.g. moon-hopper. Never change it: saves and scores use it."],
  ["tagline", "No", "One line that sells it, up to 120 characters"],
  ["description", "Yes", "Up to 400 characters"],
  ["genre", "Yes", GENRES.join(", ")],
  ["developer.name", "Yes", "Up to 60 characters"],
  ["developer.x", "No", "Your X handle without the @"],
  ["cover", "Yes", "https:// link to your cover picture"],
  ["playUrl", "Yes", "https:// link to the page that starts your game"],
  ["controls", "No", "Up to 160 characters, shown on the game page"],
  ["version", "Yes", "Like 1.0.0. Raise it when you update."],
  ["orientation", "No", '"landscape" (default) or "portrait": how phones should hold it'],
];

// ---------- the page ----------

export default function DeveloperGuideScreen() {
  const { params, decimals } = useArcade();
  const fee = params ? `${formatWif(params.listingFee, decimals)} WIF` : "100 WIF";
  const dev = params ? params.devBps / 100 : 40;
  const burn = params ? params.burnBps / 100 : 35;
  const tre = params ? params.treasuryBps / 100 : 25;
  const net = consoleConfig.networkName;
  const tWIF = consoleConfig.testnet ? "test $WIF (tWIF)" : "$WIF";

  return (
    <Screen
      title="Developer guide"
      subtitle="Everything you need to put your browser game on PlayChain, step by step, with pictures and a worked example."
      crumbs={[{ label: "Home", to: "/" }, { label: "Developers", to: "/developers" }, { label: "Guide" }]}
    >
      <div className="grid max-w-4xl gap-8 [&>*]:min-w-0 [&_p_code]:[overflow-wrap:anywhere] [&_li_code]:[overflow-wrap:anywhere]">
        <div className="grid gap-4">
          <p className="text-fg/85">
            Throughout this guide we follow <b>Ada</b>, who made a small game called <b>Moon Hopper</b>. You'll do exactly what she does, with your own game. Most
            developers finish in <b>under an hour</b>, plus the wait for website approval.
          </p>
          <FlowDiagram />
          <div className="grid gap-2 rounded-xl border border-line bg-surface/90 p-4 text-sm sm:grid-cols-3">
            <div><b>You need</b><br /><span className="text-muted">A web build of your game, a free hosting account, an X account, and a wallet such as MetaMask.</span></div>
            <div><b>It costs</b><br /><span className="text-muted">{fee} to list (burned), plus a tiny network fee in ETH.{consoleConfig.testnet ? " On the testnet both are free test tokens." : ""}</span></div>
            <div><b>You earn</b><br /><span className="text-muted">{dev}% of every $WIF vote your game gets, and 90% of every USDG tip.</span></div>
          </div>
        </div>

        <Step n={1} id="build" title="Make a web build of your game" time="Any engine that exports to HTML5">
          <p>
            PlayChain runs games in the browser. Export your game for the web: in Godot choose <b>Web</b>, in Unity <b>WebGL</b>, in Construct <b>Web (HTML5)</b>;
            Phaser, PixiJS and plain JavaScript games already are web games. You should end up with a folder that has an <code>index.html</code> in it.
          </p>
          <p>Your game runs inside a locked-down window so it can never touch players' wallets. That means a few things work differently:</p>
          <Rules />
          <Code label="If your game uses localStorage">{SAFE_STORAGE}</Code>
          <Note title="Keep it light">
            There's no size limit, but players leave if a game takes long to load: after 12 seconds PlayChain shows them a "Still loading?" bar. Aim for under about
            50 MB, and test on a phone.
          </Note>
          <Example>Ada builds Moon Hopper with Phaser. Her build is a <code>play/</code> folder with <code>index.html</code>, <code>game.js</code> and an <code>assets/</code> folder.</Example>
        </Step>

        <Step n={2} id="host" title="Put it on a website (https)" time="Free, about 10 minutes">
          <p>
            Upload the folder to any host that gives you an <b>https://</b> address. All of these are free: <b>Vercel</b>, <b>Netlify</b>, <b>Cloudflare Pages</b> and{" "}
            <b>GitHub Pages</b>. Drag and drop the folder, or connect a GitHub repo.
          </p>
          <FolderTree />
          <p>
            <b>One setting matters:</b> PlayChain reads your files from its own website, so your host must allow that (it's called CORS). Add this file next to your
            game, then redeploy:
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <Code label="Vercel: vercel.json">{VERCEL_HEADERS}</Code>
            <Code label="Netlify / Cloudflare Pages: _headers">{NETLIFY_HEADERS}</Code>
          </div>
          <Note tone="warn" title="Don't block framing">
            If your site sends <code>X-Frame-Options</code> or a <code>frame-ancestors</code> rule, PlayChain can't show your game. Most free hosts don't send them
            unless you add them.
          </Note>
          <Example>Ada uploads to Vercel and gets <code>{SITE}</code>. Her game opens at <code>{SITE}/play/index.html</code>.</Example>
        </Step>

        <Step n={3} id="cover" title="Make a cover picture" time="The first thing players see">
          <p>The cover is your game's tile on the shelf and the big picture on its page. Upload it next to your game.</p>
          <CoverMock />
          <Example>Ada saves <code>cover.png</code> at 1280 × 720 and uploads it: <code>{SITE}/cover.png</code>.</Example>
        </Step>

        <Step n={4} id="meta" title="Write your meta.json" time="A small text file that describes your game">
          <p>
            <code>meta.json</code> is your game's info card: name, picture, where to play it, controls. PlayChain reads it to build your tile and your game page.
            Copy Ada's, change the values, and upload it next to your game.
          </p>
          <Code label="meta.json (Moon Hopper)">{META_EXAMPLE}</Code>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase tracking-wide text-muted">
                <tr><th className="px-3 py-2">Field</th><th className="px-3 py-2">Needed</th><th className="px-3 py-2">Rules</th></tr>
              </thead>
              <tbody>
                {FIELDS.map(([f, req, rule]) => (
                  <tr key={f} className="border-t border-line">
                    <td className="px-3 py-2 font-mono">{f}</td>
                    <td className={`px-3 py-2 ${req === "Yes" ? "font-bold" : "text-muted"}`}>{req}</td>
                    <td className="px-3 py-2 text-fg/85">{rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted">The whole file must be under 16 KB, and its own link must be https:// and under 256 characters.</p>
          <Note title="Check it before you list">
            On the <Link to="/developers" className="font-bold text-accent-text">Developers page</Link>, paste your meta.json link into <b>Your meta.json URL</b>. If
            it's right, your tile appears on the right. If not, PlayChain tells you exactly what to fix. You don't need a wallet for this.
          </Note>
          <Figure src="/guide/list-form.webp" alt="The meta.json URL box with a working link and the game's tile preview" caption="A good link: the tile preview appears on the right (here with Neon Tide's real meta.json)." />
          <Figure src="/guide/list-error.webp" alt="The meta.json URL box showing an error" caption="A common mistake: pasting the game's page instead of meta.json. PlayChain says what's wrong." />
        </Step>

        <Step n={5} id="approval" title="Get your website approved" time="A one-minute check, then usually within a day">
          <p>
            To keep players safe, PlayChain only plays games from websites it has approved. On the Developers page, under <b>Get your website approved</b>,
            paste your meta.json link and press <b>Check my game</b>. PlayChain tests everything it needs, the same way players will load your game:
          </p>
          <ul className="grid list-disc gap-1 pl-5 text-fg/85">
            <li>it can read your meta.json (this is where a missing CORS file shows up),</li>
            <li>meta.json is filled in correctly,</li>
            <li>your cover picture loads,</li>
            <li>your game page answers.</li>
          </ul>
          <p>When all four are green, press <b>Request approval</b>. Add your X handle or email if you'd like a message when it's done. The page shows when you're approved, and you can list straight away.</p>
          <Figure src="/guide/approval.webp" alt="The approval check with four green checks" caption="All four checks green: this game's website is ready (here with Signal Lost, whose site is already approved)." />
          <Example>Ada pastes <code>{SITE}/meta.json</code>, gets four green checks, adds @adamakesgames and presses Request approval. The next morning the page says her site is approved.</Example>
          <Note title="Prefer X or email?">
            You can still <a className="font-bold text-accent-text" href={`https://x.com/intent/post?text=${encodeURIComponent(`@${consoleConfig.links.ownerX} Please approve my website for PlayChain: ${SITE}`)}`} target="_blank" rel="noreferrer">post to @{consoleConfig.links.ownerX}</a>,
            or email <a className="font-bold text-accent-text" href={`mailto:${consoleConfig.links.supportEmail}?subject=${encodeURIComponent("[Developer] Website approval")}`}>{consoleConfig.links.supportEmail}</a>.
          </Note>
        </Step>

        <Step n={6} id="wallet" title="Set up your wallet" time="About 5 minutes">
          <ol className="grid list-decimal gap-2 pl-5">
            <li>Install <b>MetaMask</b> (or another wallet) and create a wallet. Write the recovery phrase on paper and never share it with anyone.</li>
            <li>On PlayChain press <b>Connect wallet</b>. PlayChain offers to add <b>{net}</b> to your wallet: accept.</li>
            {consoleConfig.testnet ? (
              <>
                <li>Get free test ETH for network fees from the <a className="font-bold text-accent-text" href={consoleConfig.gasFaucet} target="_blank" rel="noreferrer">Robinhood Chain faucet</a>.</li>
                <li>Open the wallet panel on PlayChain and claim free {tWIF} from the faucet button: enough to list and to vote.</li>
              </>
            ) : (
              <li>Have at least {fee} and a little ETH on Robinhood Chain for fees.</li>
            )}
          </ol>
          <Note tone="warn" title="Stay safe">PlayChain will never ask for your recovery phrase or private key. Anyone who does is trying to steal from you.</Note>
        </Step>

        <Step n={7} id="list" title="List your game" time="Two clicks in your wallet">
          <p>
            Back on the <Link to="/developers" className="font-bold text-accent-text">Developers page</Link>, paste your meta.json link, check the tile preview, then
            press <b>Approve and list</b>. Your wallet asks you to confirm twice:
          </p>
          <WalletMock fee={fee} />
          <p>
            The {fee} fee is burned (gone for good), and your game gets an id on {net}. It shows on the shelf within about 15 seconds. You'll see links to both
            transactions on the block explorer.
          </p>
          <Example>Ada pastes <code>{SITE}/meta.json</code>, sees her Moon Hopper tile, presses Approve and list, and confirms twice. Moon Hopper is game #5.</Example>
        </Step>

        <Step n={8} id="earn" title="Your game is live: get votes and tips" time="From day one">
          <Figure src="/guide/shelf.webp" alt="The PlayChain game shelf with four games" caption="Your tile joins the shelf. The more votes, the higher it sits." />
          <p>
            Every player can play your game for free. When they like it, they <b>vote with $WIF</b> on your game's page, and you get your share instantly. The game
            with the most votes today takes the <b>Spotlight</b>, the big hero spot on the home screen.
          </p>
          <SplitBar dev={dev} burn={burn} tre={tre} />
          <Figure src="/guide/game-page.webp" alt="A game page with Play, Vote and Tip in USDG" caption="Your game page: Play, Vote with $WIF, and Tip in USDG (90% of every tip goes to you)." />
          <Note title="Get more votes">
            Share your game page link on X, ask your players to vote, and post your score with PlayChain's share card. Votes from your own wallet count for the race,
            but your {dev}% developer share of them is burned, so the Spotlight can't be bought cheaply.
          </Note>
        </Step>

        <Step n={9} id="bridge" title="Optional: connect your game to PlayChain" time="10 lines of JavaScript">
          <p>
            Your game works without this, but these messages make it feel built in: saves that last, scores in PlayChain's high scores, and pausing when the player
            opens the PlayChain menu.
          </p>
          <Code label="JavaScript, inside your game">{BRIDGE_EXAMPLE}</Code>
          <p className="text-sm text-muted">
            Unity and Godot: call the same <code>parent.postMessage</code> lines from a small JavaScript plugin (Unity <code>.jslib</code>, Godot{" "}
            <code>JavaScriptBridge.eval</code>). Scores are for display only; they never go onchain.
          </p>
        </Step>

        <section id="update" className="scroll-mt-28 border-t border-line pt-8 sm:scroll-mt-40">
          <h2 className="mb-3 font-display text-2xl font-extrabold">Updating your game later</h2>
          <ul className="grid list-disc gap-1.5 pl-5 text-fg/85">
            <li><b>New build, same address:</b> just upload it. Players get it next time they play. Raise <code>version</code> in meta.json.</li>
            <li><b>New name, picture or address:</b> edit meta.json. If its link changes, use <b>Your games → Edit URI</b> on the Developers page (one transaction, no fee).</li>
            <li><b>Never change the slug</b>: players' saves and high scores are stored under it.</li>
          </ul>
        </section>

        <section id="help" className="scroll-mt-28 border-t border-line pt-8 sm:scroll-mt-40">
          <h2 className="mb-3 font-display text-2xl font-extrabold">Something not working?</h2>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase tracking-wide text-muted"><tr><th className="px-3 py-2">You see</th><th className="px-3 py-2">Fix</th></tr></thead>
              <tbody>
                {[
                  ["\"metadata is larger than 16 KB\"", "You pasted the game's page, not meta.json. Use the link that ends in meta.json."],
                  ["\"Failed to fetch\"", "PlayChain isn't allowed to read your meta.json: add the CORS file from step 2 and redeploy."],
                  ["\"metadata returned HTTP 404\"", "Nothing is at that link. Open it in your browser and fix the address or upload the file."],
                  ["A red list of field errors", "Fix each field it names (see the table in step 4) and upload meta.json again."],
                  ["\"The playUrl's website isn't approved yet\"", "Do step 5 and wait for the reply."],
                  ["The game stays black inside PlayChain", "Your host is missing the CORS file (step 2), or the game reads localStorage without try/catch (step 1)."],
                  ["\"Still loading?\" stays on screen", "Send playchain:ready when your game has loaded (step 9)."],
                  ["The Approve and list button is grey", `Connect your wallet, switch to ${net}, and make sure you have ${fee}.`],
                ].map(([a, b]) => (
                  <tr key={a} className="border-t border-line"><td className="px-3 py-2 font-medium">{a}</td><td className="px-3 py-2 text-fg/85">{b}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-fg/85">
            Still stuck? <Link to="/contact?topic=developer" className="font-bold text-accent-text">Contact us</Link> or email{" "}
            <a className="font-bold text-accent-text" href={`mailto:${consoleConfig.links.supportEmail}`}>{consoleConfig.links.supportEmail}</a>.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-surface/90 p-5">
          <h2 className="mb-3 font-display text-xl font-extrabold">Checklist</h2>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {[
              "Web build with index.html",
              "Hosted on https:// with the CORS file",
              "No localStorage crashes, no fullscreen by itself",
              "1280 × 720 cover uploaded",
              "meta.json uploaded and previews on the Developers page",
              "Website approved",
              `Wallet on ${net} with ${fee} and a little ETH`,
              "Listed, and shared with your players",
            ].map((t) => (
              <li key={t} className="flex gap-2"><Icon name="check" className="mt-0.5 size-4 shrink-0 text-accent-text" />{t}</li>
            ))}
          </ul>
          <Link to="/developers" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 font-bold uppercase tracking-wide text-on-accent hover:bg-accent-hover">
            Go to the Developers page <Icon name="chevronRight" className="size-4" />
          </Link>
        </section>
      </div>
      <Footer />
    </Screen>
  );
}
