import { useState, type JSX, type KeyboardEvent } from "react";
import { Logo, Swap } from "./ui.tsx";

interface Way {
  name: string;
  funder: string;
  price: string;
  fits: string;
}
const WAYS: readonly Way[] = [
  { name: "Send from your main wallet", funder: "Your main wallet", price: "The two wallets are tied in public, for good", fits: "Never, if you want them kept apart" },
  { name: "Withdraw from an exchange", funder: "The exchange", price: "You repeat it by hand each time a wallet runs low, and the exchange knows who you are", fits: "A good one-time answer if you have an account" },
  { name: "Sponsored gas", funder: "Nobody, there is no transfer", price: "A sponsor decides which transactions it pays for, and the wallet still holds no BNB", fits: "An app you use already sponsors you" },
  { name: "Public swap to the new wallet", funder: "The swap route", price: "Your deposit and the new wallet sit in one quote", fits: "A single top-up where that does not matter" },
  { name: "Nofunder", funder: "NEAR Intents route", price: "NEAR sees both sides, and the size and time of each payment stay public", fits: "Several wallets that must stay fuelled and apart" },
];
const STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

export function Ways(): JSX.Element {
  const [chosen, setChosen] = useState(WAYS.length - 1);
  const way = WAYS[chosen];
  const move = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (chosen + step + WAYS.length) % WAYS.length;
    setChosen(next);
    event.currentTarget.querySelectorAll("button")[next]?.focus();
  };
  return (
    <section className="ways light" id="ways" aria-labelledby="ways-title">
      <div className="wrap">
        <div className="head">
          <h2 id="ways-title">Five ways to get gas into a new wallet</h2>
          <p>Pick one and read the first line of the new wallet’s history, the way anyone else can</p>
        </div>
        <div className="compare">
          <div className="way-list" role="radiogroup" aria-label="Ways to pay for gas" onKeyDown={move}>
            {WAYS.map(({ name }, i) => <button key={name} role="radio" aria-checked={i === chosen} tabIndex={i === chosen ? 0 : -1} onClick={() => setChosen(i)}>{name}</button>)}
          </div>
          <div className="explorer" aria-live="polite">
            <p className="explorer-bar"><Logo of="bnb" />New wallet<code>0x1111…1111</code></p>
            {way && (
              <Swap id={way.name}>
                <p className="first">First funded by</p>
                <p className="funder">{way.name === "Nofunder" && <Logo of="near" />}{way.funder}</p>
                <dl><dt>The catch</dt><dd>{way.price}</dd><dt>Fits when</dt><dd>{way.fits}</dd></dl>
              </Swap>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
