import type { JSX, ReactNode } from "react";
import { DAILY_DROPS, DROP, MAX_WALLETS } from "../src/core/policy.ts";
import { toBnb } from "./rehearsal.ts";
import { Footer } from "./run.tsx";
import { INSTALL, Mark, PORTAL, REPO } from "./ui.tsx";

const DOCS = `${REPO}/blob/main`;
const drop = `${toBnb(DROP)} BNB`;

interface Part {
  id: string;
  title: string;
  body: ReactNode;
}
const PARTS: readonly Part[] = [
  {
    id: "need",
    title: "What you need",
    body: (
      <ul>
        <li>A Mac, Linux or Windows computer that can stay awake while the keeper works</li>
        <li>A browser with passkey support, such as Chrome or Safari</li>
        <li>A partner key from the <a href={PORTAL}>NEAR Intents partner portal</a>. NEAR Intents is the service that holds your private balance, and the key is your access to it. You sign in there with your email</li>
        <li>The addresses of one to five new wallets, and one more address for leftovers if you want them back</li>
        <li>About 0.01 BNB on BNB Chain, which covers four payments with their route fees, up to 5% each. Nofunder itself charges nothing. NEAR Intents has no test network, so this is real money, and nobody has run Nofunder with real funds yet</li>
      </ul>
    ),
  },
  {
    id: "install",
    title: "Install it",
    body: (
      <>
        <p>On macOS or Linux:</p>
        <pre tabIndex={0}><code>{INSTALL.macos}</code></pre>
        <p>On Windows, in PowerShell:</p>
        <pre tabIndex={0}><code>{INSTALL.windows}</code></pre>
        <p>The script picks the file for your system, checks its SHA-256 sum and installs it for your user only. Everything it needs is inside. You can read the <a href={`${DOCS}/scripts/install.sh`}>macOS and Linux</a> or <a href={`${DOCS}/scripts/install.ps1`}>Windows</a> script first, or <a href={`${REPO}/releases/latest`}>download a file</a>, unpack it and run <code>bin/nofunder</code> inside.</p>
        <p>Start the keeper with the command it prints. Once its folder is on your PATH, that is:</p>
        <pre tabIndex={0}><code>nofunder</code></pre>
        <p>Its page opens at <code>http://localhost:4173</code> and walks you through the four steps below. Leave the terminal window open.</p>
      </>
    ),
  },
  {
    id: "key",
    title: "1. Connect your key",
    body: <p>Make a key in the <a href={PORTAL}>partner portal</a> and paste it into the page. The keeper checks it with NEAR Intents, then saves it in <code>~/.nofunder</code>, in a file for your user only. Every agent you make belongs to that key, so keep the account.</p>,
  },
  {
    id: "sign",
    title: "2. Sign the rules",
    body: (
      <>
        <p>List up to {MAX_WALLETS} new wallets. Your passkey signs rules that allow only BNB, only to those addresses, {drop} at a time and at most {DAILY_DROPS} times a day.</p>
        <p>Add a return address if you want leftovers back. It cannot be added later. Do not use your main wallet: each return is public and would tie that wallet to the route.</p>
      </>
    ),
  },
  {
    id: "deposit",
    title: "3. Deposit once",
    body: <p>Ask for a deposit address and send BNB to it on BNB Chain. The page shows the minimum and when the address expires. Never pay an expired address, and ask for a new one for each deposit.</p>,
  },
  {
    id: "on",
    title: "4. Turn the keeper on",
    body: <p>The first payment waits 20 to 90 minutes after your deposit, chosen at random. After that the keeper tops up any listed wallet that falls below 0.0005 BNB, with a new wait before each payment. The logbook links every payment to BscScan.</p>,
  },
  {
    id: "stop",
    title: "Stop, take money back, remove it",
    body: (
      <ul>
        <li><b>Stop:</b> turn the switch off, or press Ctrl+C in the terminal</li>
        <li><b>Take money back:</b> press <b>Return {drop}</b> as often as you need. It only works with a return address, and an amount too small for one payment stays behind</li>
        <li><b>Mind the date:</b> the keeper’s permission ends after 90 days and cannot be renewed. Take back what is left before then</li>
        <li><b>Remove:</b> delete <code>~/.local/bin/nofunder</code> and <code>~/.local/share/nofunder</code>, or <code>%LOCALAPPDATA%\Nofunder</code> on Windows. Delete <code>~/.nofunder</code> only once your balance is empty, because it holds the permission to pay out</li>
      </ul>
    ),
  },
  {
    id: "trouble",
    title: "If something goes wrong",
    body: (
      <ul>
        <li><b>The window closed or the computer slept:</b> start Nofunder again. It follows the payment it was making and never sends that one twice</li>
        <li><b>The outcome is not known yet:</b> NEAR Intents has not said whether a payment left. Do not pay that wallet yourself. The keeper keeps asking and writes the answer in the logbook</li>
        <li><b>A payment did not go through:</b> the keeper turns itself off and says why. Turn it on again to go on. It only pays wallets that are still empty</li>
        <li><b>Your key stopped working:</b> make a new one in the same partner account and paste it into the page. Your balance and rules stay</li>
        <li><b>NEAR Intents or BNB Chain does not answer:</b> wait. Nothing is paid until both can be read, and the keeper goes on by itself</li>
      </ul>
    ),
  },
  {
    id: "options",
    title: "Options",
    body: (
      <>
        <p>Set these in front of the command, for example <code>PORT=4180 nofunder</code>, or <code>$env:PORT=4180; nofunder</code> in PowerShell.</p>
        <dl>
          <dt><code>BSC_RPC_URL</code></dt><dd>Your own BNB Chain node. The default provider sees your IP address next to all your new wallets, so set this if you can</dd>
          <dt><code>DELAY_MINUTES</code></dt><dd>The random wait, <code>20-90</code> by default. A longer one is harder to match</dd>
          <dt><code>PORT</code></dt><dd><code>4173</code> by default</dd>
        </dl>
      </>
    ),
  },
  {
    id: "more",
    title: "Read more",
    body: (
      <ul>
        <li><a href={`${DOCS}/README.md#other-ways-to-get-gas-into-a-new-wallet`}>Other ways to get gas</a>, and when they fit better</li>
        <li><a href={`${DOCS}/docs/THREAT-MODEL.md`}>Threat model</a>: who can see what, and what is not defended</li>
        <li><a href={`${DOCS}/SECURITY.md`}>Security</a>: how to report a problem</li>
        <li><a href={REPO}>Source code</a></li>
      </ul>
    ),
  },
];

/** Plain HTML: the page ships no script. */
export function Guide(): JSX.Element {
  return (
    <>
      <a className="skip" href="#need">Skip to content</a>
      <header><div className="wrap"><a href="./" className="brand"><Mark />Nofunder</a><p className="here">Guide</p></div></header>
      <main className="guide-page wrap">
        <nav aria-label="On this page">{PARTS.map(({ id, title }) => <a key={id} href={`#${id}`}>{title}</a>)}</nav>
        <article>
          <h1>Run the keeper</h1>
          {PARTS.map(({ id, title, body }) => <section key={id} id={id}><h2>{title}</h2>{body}</section>)}
        </article>
      </main>
      <Footer />
    </>
  );
}
