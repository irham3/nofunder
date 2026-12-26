import { MagnifyingGlass } from "@phosphor-icons/react";
import { useRef, useState, type JSX } from "react";
import { clock, EXAMPLE_NIGHT, EXAMPLE_WALLETS, LETTERS } from "./rehearsal.ts";
import type { Landmark, Station } from "./scene/station.ts";
import { change, CLOSED, type Layout, type Payer, type StationState } from "./scene/state.ts";
import { Logo, Segments, Swap } from "./ui.tsx";
import { isNarrow, prefersCalm, useStation } from "./use-station.ts";

const PAYERS = [["wallet", "My main wallet"], ["nofunder", "Nofunder"]] as const;
const NEW = EXAMPLE_WALLETS.slice(0, 3).map((address, i) => {
  const order = EXAMPLE_NIGHT.findIndex((drop) => drop.index === i);
  return { address, letter: LETTERS[i] ?? "?", order, at: EXAMPLE_NIGHT[order]?.at ?? 0 };
});
const COPY = {
  wallet: { payer: "Your main wallet", verdict: "All 3 point to you", why: "Open any new wallet, and your main one is its first funder", trace: "It leads to you", traced: "was paid by your main wallet, so the trail leads to you" },
  nofunder: { payer: "NEAR Intents", verdict: "0 of 3 point to you", why: "Your deposit shows, but no transfer joins it to a new wallet", trace: "The trail ends at the route", traced: "was paid by the route, so the trail ends there" },
} as const;
/** The canopy is this many metres high, and one column of the table is one bay of six metres. */
const ROOF = 5.17;
const BAY = 6;

const layout = (): Layout => (isNarrow() ? "tall" : "wide");

export function Hero({ paused }: { paused: boolean }): JSX.Element {
  const [payer, setPayer] = useState<Payer>("nofunder");
  const [traced, setTraced] = useState<number | null>(null);
  const section = useRef<HTMLElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const firstBay = useRef<HTMLButtonElement>(null);
  const tags = useRef<Partial<Record<Landmark, HTMLElement | null>>>({});
  const now = useRef<StationState>(CLOSED);
  const run = useRef(0);

  const play = (station: Station, next: Payer): void => {
    const from = now.current;
    station.stop();
    const step = (t: number): void => {
      now.current = change(from, next, t);
      station.set(now.current);
    };
    if (prefersCalm()) step(1);
    else void station.tween(1900, step);
  };

  /** The scene takes its scale from the table, so each column stands over its own bay. */
  const place = (station: Station): void => {
    const box = section.current?.getBoundingClientRect();
    const roof = table.current?.getBoundingClientRect();
    const bay = firstBay.current?.getBoundingClientRect();
    if (!box || !roof || !bay) return;
    const unit = bay.width / BAY;
    station.setLayout(layout());
    station.setView({ x0: bay.left - box.left, unit, ground: roof.bottom - box.top + ROOF * unit, width: Math.round(box.width), height: Math.round(box.height) });
    station.set(now.current);
    for (const landmark of ["you", "tank"] as const) {
      const { x, y } = station.locate(landmark);
      tags.current[landmark]?.style.setProperty("translate", `${x.toFixed(1)}px ${y.toFixed(1)}px`);
    }
  };

  const { canvas, station, live } = useStation({
    paused, layout, place,
    ready: (made) => play(made, payer),
  });

  const choose = (next: Payer): void => {
    run.current++;
    setPayer(next);
    setTraced(null);
    if (station.current) play(station.current, next);
  };
  const follow = async (wallet: number): Promise<void> => {
    const mine = ++run.current;
    if (!prefersCalm()) await station.current?.trace(wallet, payer === "wallet");
    if (run.current === mine) setTraced(wallet);
  };
  const copy = COPY[payer];
  const direct = payer === "wallet";

  return (
    <section className="hero" id="top" ref={section}>
      {!live && (
        <picture>
          <source media="(max-width: 720px)" srcSet={`./station-${payer}-phone.jpg`} />
          <img className="still" src={`./station-${payer}.jpg`} fetchPriority="high" alt={direct ? "A filling station at dusk. White hoses run from your car to three other cars" : "A filling station at dusk. Your car fills a closed tank outside. Under the roof, three pumps fuel three other cars"} />
        </picture>
      )}
      <canvas ref={canvas} aria-hidden="true" hidden={!live} />
      <div className="wrap hero-in">
        <div className="pitch">
          <h1>Fund a new BNB wallet <span>without linking your main one</span></h1>
          <p>Whoever sends a wallet its first gas is public for good. Deposit once into a private balance at NEAR Intents, and Nofunder pays your new wallets from there</p>
        </div>
        <div className="ledger" ref={table}>
          <div className="ledger-bar">
            <h2><Logo of="bnb" />What a stranger sees on BNB Chain</h2>
            <p>Example<span>, no real drop has run yet</span></p>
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
              <p className="example">Example, no real drop yet</p>
            </div>
            {NEW.map(({ address, letter, order, at }, i) => {
              const delay = (direct ? i : order) * 0.22;
              return (
                <button key={letter} className="bay" ref={i === 0 ? firstBay : undefined} onClick={() => void follow(i)} aria-label={`Follow the money of wallet ${letter}, first funded by ${copy.payer}`}>
                  <span className="bay-name">Wallet {letter}<code>{address.slice(0, 6)}…</code></span>
                  <span className="bay-from">First funded by</span>
                  <Swap id={payer} delay={delay}>
                    <span className="payer">{!direct && <Logo of="near" />}{copy.payer}</span>
                    <span className="paid"><b>0.002 BNB</b> {direct ? "straight away" : `after ${clock(at)}`}</span>
                  </Swap>
                  <span className="follow"><MagnifyingGlass size={16} weight="bold" aria-hidden="true" />{traced === i ? copy.trace : "Follow the money"}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="tags" aria-hidden="true" hidden={!live}>
        <span ref={(node) => { tags.current.you = node; }}>Your main wallet</span>
        <span ref={(node) => { tags.current.tank = node; }} data-off={direct || undefined}>Your private balance</span>
      </div>
    </section>
  );
}
