import type { JSX } from "react";
import { STEPS } from "./keeper-api.ts";
import { Logo, PORTAL, REPO } from "./ui.tsx";

export function Run(): JSX.Element {
  return (
    <section className="run" id="run" aria-labelledby="run-title">
      <img src="./station/night-3.webp" alt="" width={2560} height={1024} loading="lazy" />
      <div className="wrap">
        <div className="run-in">
          <h2 id="run-title">Four steps, then it runs</h2>
          <p>Have ready: a computer that stays awake, a browser with passkeys, a key from the <a href={PORTAL}>NEAR Intents partner portal</a>, up to five new wallet addresses and about 0.01 BNB. It is real money, as there is no test network</p>
          <ol className="steps">{STEPS.map((step, i) => <li key={step}><b>{i + 1}</b>{step}</li>)}</ol>
          <p className="run-links"><a className="button" href="./guide.html">Read the guide</a><a className="button second" href="./plan.html">Plan my wallets</a></p>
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
      <p><a href={REPO}>MIT licensed</a> <a href={`${REPO}/blob/main/SECURITY.md`}>Security</a> Not for getting around airdrop rules. The logos belong to their owners</p>
    </div>
  </footer>
);
