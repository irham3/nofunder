import { Check, Copy, GithubLogo } from "@phosphor-icons/react";
import { useState, type JSX } from "react";
import { Logo, REPO } from "./ui.tsx";

const COMMANDS = `git clone ${REPO}\ncd nofunder && npm ci\ncp .env.example .env\nnpm run dev`;
const COPY_LABEL = { ready: "Copy", copied: "Copied", failed: "Select the text to copy" } as const;

export function Run(): JSX.Element {
  const [state, setState] = useState<keyof typeof COPY_LABEL>("ready");
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(COMMANDS);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("ready"), 1800);
  };
  const Icon = state === "copied" ? Check : Copy;
  return (
    <section className="run" id="run" aria-labelledby="run-title">
      <img src="./station/night-3.webp" alt="" width={2560} height={1024} loading="lazy" />
      <div className="wrap">
        <div className="run-in">
          <h2 id="run-title">Run the station yourself</h2>
          <p>Needs Node 24, a NEAR Intents partner key and about 0.01 BNB. The keeper stays on your computer</p>
          <div className="terminal">
            <div>Terminal<button onClick={() => void copy()}><Icon size={17} aria-hidden="true" /><span role="status">{COPY_LABEL[state]}</span></button></div>
            <pre tabIndex={0} aria-label="Commands to run Nofunder"><code>{COMMANDS}</code></pre>
          </div>
          <a className="button" href={REPO}><GithubLogo size={18} weight="fill" aria-hidden="true" />Read the code</a>
        </div>
      </div>
    </section>
  );
}

export const Footer = (): JSX.Element => (
  <footer>
    <div className="wrap">
      <p className="built">Built on <a href="https://www.bnbchain.org"><img src="./brand/partners/bnb-chain-logo.svg" alt="BNB Chain" height={22} /></a></p>
      <p className="built">Uses <a href="https://near-intents.org"><Logo of="near" />NEAR Intents</a></p>
      <p>MIT licensed and unaudited. It moves real funds. Not for getting around airdrop rules. Logos belong to their owners, who do not endorse Nofunder</p>
    </div>
  </footer>
);
