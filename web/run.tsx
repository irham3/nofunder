import { Check, Copy, GithubLogo } from "@phosphor-icons/react";
import { useState, type JSX } from "react";
import { INSTALL, Logo, REPO } from "./ui.tsx";

const COPY_LABEL = { ready: "Copy", copied: "Copied", failed: "Select the text to copy" } as const;

export function Run(): JSX.Element {
  const [state, setState] = useState<keyof typeof COPY_LABEL>("ready");
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(INSTALL);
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
          <h2 id="run-title">Run it on your computer</h2>
          <p>One line installs the keeper on macOS or Linux. Its page then takes you through your key, the rules and the deposit</p>
          <div className="terminal">
            <div>Terminal<button onClick={() => void copy()}><Icon size={17} aria-hidden="true" /><span role="status">{COPY_LABEL[state]}</span></button></div>
            <pre tabIndex={0} aria-label="Command to install Nofunder"><code>{INSTALL}</code></pre>
          </div>
          <p className="run-links"><a className="button" href="./guide.html">Read the guide</a><a className="button second" href={REPO}><GithubLogo size={18} weight="fill" aria-hidden="true" />Read the code</a></p>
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
