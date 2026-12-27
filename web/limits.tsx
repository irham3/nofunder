import { useState, type JSX } from "react";
import { Segments } from "./ui.tsx";

type Viewer = "stranger" | "near" | "you";
const VIEWERS = [["stranger", "A stranger"], ["near", "NEAR"], ["you", "You"]] as const;
const FACTS = [
  { about: "Your deposit", shown: "0.01 BNB, from you to NEAR Intents" },
  { about: "Each payment", shown: "0.002 BNB, with its exact time" },
  { about: "Who paid it", shown: "An address on the NEAR Intents route. Which one is not checked yet" },
] as const;
const MORE = [
  { title: "Real money only", body: "NEAR Intents has no test network, so start small" },
  { title: "You can still link them", body: "Do not send money between these wallets" },
  { title: "The past stays", body: "A wallet you already funded stays linked" },
] as const;

export function Limits(): JSX.Element {
  const [viewer, setViewer] = useState<Viewer>("stranger");
  const hidden = viewer === "stranger";
  return (
    <section className="limits light" id="limits" aria-labelledby="limits-title">
      <div className="wrap">
        <div className="head">
          <h2 id="limits-title">Private from the public, not from everyone</h2>
          <p>Switch who is looking</p>
        </div>
        <div className="views">
          <Segments legend="Look as" options={VIEWERS} value={viewer} onChange={setViewer} />
          <dl className="facts">
            {FACTS.map(({ about, shown }) => <div key={about}><dt>{about}</dt><dd>{shown}</dd></div>)}
            <div>
              <dt>Which wallets are yours</dt>
              <dd aria-live="polite">
                <span aria-hidden={hidden}>Wallets A, B and C</span>
                <span className="cover" data-on={hidden} aria-hidden={!hidden}>Not shown, but timing can hint at it</span>
              </dd>
            </div>
          </dl>
        </div>
        <ul className="more">{MORE.map(({ title, body }) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ul>
      </div>
    </section>
  );
}
