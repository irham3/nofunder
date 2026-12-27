import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { useState, type JSX } from "react";
import { clock, EXAMPLE_NIGHT, EXAMPLE_WALLETS, LETTERS } from "./rehearsal.ts";
import { Start } from "./start.tsx";
import { TRACES } from "./traces.ts";
import { Logo, Segments, Swap } from "./ui.tsx";

type Payer = "wallet" | "nofunder";
const PAYERS = [["wallet", "My main wallet"], ["nofunder", "Nofunder"]] as const;
const NEW = EXAMPLE_WALLETS.slice(0, 3).map((address, i) => ({ address, letter: LETTERS[i] ?? "?", at: EXAMPLE_NIGHT.find((drop) => drop.index === i)?.at ?? 0 }));
const COPY = {
  wallet: { payer: "Your main wallet", verdict: "All 3 point to you", why: "Your main wallet is the first funder", trace: "It leads to you", traced: "was paid by your main wallet, so the trail leads to you" },
  nofunder: { payer: "NEAR Intents", verdict: "0 of 3 point to you", why: "No transfer joins your deposit to them", trace: "The trail ends at the route", traced: "was paid by the route, so the trail ends there" },
} as const;
const ALT = {
  wallet: "A filling station at dusk. White hoses run from your car to three other cars",
  nofunder: "A filling station at dusk. Your car fills a closed tank outside. Under the roof, three pumps fuel three other cars",
} as const;

function Photo({ of, shown }: { of: Payer; shown: boolean }): JSX.Element {
  return (
    <picture data-of={of} data-shown={shown}>
      <source media="(max-width: 720px)" srcSet={`./station/phone-${of}.webp`} />
      <img src={`./station/hero-${of}-2560.webp`} srcSet={`./station/hero-${of}-2560.webp 2560w, ./station/hero-${of}-3840.webp 3840w`} sizes="194vw" alt={shown ? ALT[of] : ""} fetchPriority={of === "nofunder" ? "high" : "low"} />
    </picture>
  );
}

/** A light that runs along one hose, from the new wallet back to whoever paid it. */
function Trace({ payer, wallet, onEnd }: { payer: Payer; wallet: number; onEnd: () => void }): JSX.Element {
  return (
    <>
      {(["wide", "phone"] as const).map((shape) => (
        <svg key={shape} className={`trace ${shape}`} viewBox={TRACES[shape].viewBox} aria-hidden="true">
          <path d={TRACES[shape][payer][wallet]} pathLength={1} onAnimationEnd={onEnd} />
        </svg>
      ))}
    </>
  );
}

export function Hero(): JSX.Element {
  const [payer, setPayer] = useState<Payer>("nofunder");
  const [tracing, setTracing] = useState<number | null>(null);
  const [traced, setTraced] = useState<number | null>(null);
  const choose = (next: Payer): void => {
    setPayer(next);
    setTracing(null);
    setTraced(null);
  };
  const arrive = (): void => {
    setTraced(tracing);
    setTracing(null);
  };
  const copy = COPY[payer];
  const direct = payer === "wallet";

  return (
    <section className="hero" id="top">
      <div className="station">
        <Photo of="nofunder" shown={!direct} />
        <Photo of="wallet" shown={direct} />
        {tracing !== null && <Trace key={`${payer}-${tracing}`} payer={payer} wallet={tracing} onEnd={arrive} />}
        <span className="tag you" aria-hidden="true">Your main wallet</span>
        <span className="tag tank" aria-hidden="true" data-off={direct || undefined}>Your private balance</span>
      </div>
      <div className="wrap hero-in">
        <div className="pitch">
          <div>
            <h1>Fund a new BNB wallet <span>without linking your main one</span></h1>
            <p>Whoever sends a wallet its first gas stays public for good. Deposit once into a private balance at NEAR Intents, and Nofunder pays your new wallets from there</p>
            <a className="button big" href="./plan.html">Plan my wallets<ArrowRight size={19} weight="bold" aria-hidden="true" /></a>
          </div>
          <Start />
        </div>
        <div className="ledger">
          <div className="ledger-bar">
            <h2><Logo of="bnb" />What a stranger sees on BNB Chain</h2>
            <p>Example<span>, no real payment yet</span></p>
          </div>
          <div className="ledger-grid" data-payer={payer}>
            <div className="asker">
              <Segments legend="Who pays the gas?" options={PAYERS} value={payer} onChange={choose} />
              <div role="status">
                <Swap id={`${payer}-${traced}`} className="verdict">
                  <strong>{copy.verdict}</strong>
                  <p>{traced === null ? copy.why : `Wallet ${LETTERS[traced] ?? "?"} ${copy.traced}`}</p>
                </Swap>
              </div>
              <p className="example">Example, no real payment yet</p>
            </div>
            {NEW.map(({ address, letter, at }, i) => (
              <button key={letter} className="bay" onClick={() => setTracing(i)} aria-label={`Follow the money of wallet ${letter}, first funded by ${copy.payer}`}>
                <span className="bay-name">Wallet {letter}<code>{address.slice(0, 6)}…</code></span>
                <span className="bay-from">First funded by</span>
                {/* The words follow the picture, outwards from your car or back towards it. The leaving words hold the wait. */}
                <Swap id={payer} delay={0.35 + (direct ? 2 - i : i) * 0.16}>
                  <span className="payer">{!direct && <Logo of="near" />}{copy.payer}</span>
                  <span className="paid"><b>0.002 BNB</b> {direct ? "straight away" : `after ${clock(at)}`}</span>
                </Swap>
                <span className="follow"><MagnifyingGlass size={16} weight="bold" aria-hidden="true" />{traced === i ? copy.trace : "Follow the money"}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
