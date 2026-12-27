import { ArrowsClockwise, Check, Copy, Shuffle, Trash } from "@phosphor-icons/react";
import { useEffect, useRef, useState, type FormEvent, type JSX } from "react";
import type { Address } from "viem";
import { parseEther } from "viem/utils";
import { MAX_SPEND, MAX_WALLETS, parseWallets, REFILL_BELOW } from "../src/core/policy.ts";
import { readWallets, type Reading, type WalletState } from "./chain.ts";
import { Chart, MAX_DEPOSIT } from "./chart.tsx";
import { scanUrl } from "./keeper-api.ts";
import { clock, EXAMPLE_WALLETS, LETTERS, rehearse, seeded, short, toBnb } from "./rehearsal.ts";
import { Footer } from "./run.tsx";
import { Start } from "./start.tsx";
import { Mark, PORTAL, Range, Swap } from "./ui.tsx";

/** What the visitor chose. It is kept in this browser, and balances are read again on every visit. */
interface Plan {
  wallets: Address[];
  deposit: number;
  seed: number;
  /** "example" never asks the chain; "unchecked" is the visitor's own choice not to. */
  source: "chain" | "unchecked" | "example";
}
const KEY = "nofunder.plan";
const LEAST_DEPOSIT = 0.003;
const COPY = "Copy the wallets that need gas";
const newSeed = (): number => 1 + Math.floor(Math.random() * 2_000_000_000);
/** Enough for one payment to each wallet, in whole steps of the slider. */
const suggest = (empty: number): number => Math.max(LEAST_DEPOSIT, Math.ceil(empty * toBnb(MAX_SPEND) * 1000) / 1000);

function saved(): Plan | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (typeof value !== "object" || value === null || !("wallets" in value) || !("deposit" in value) || !("seed" in value) || !("source" in value)) return null;
    const { deposit, seed, source } = value;
    if (typeof deposit !== "number" || deposit < LEAST_DEPOSIT || deposit > MAX_DEPOSIT || typeof seed !== "number" || seed < 1 || (source !== "chain" && source !== "unchecked")) return null;
    return { wallets: parseWallets(value.wallets), deposit, seed, source };
  } catch (error) {
    console.warn("The saved plan could not be read:", error);
    return null;
  }
}

function keep(plan: Plan | null): void {
  try {
    if (plan && plan.source !== "example") localStorage.setItem(KEY, JSON.stringify(plan));
    else localStorage.removeItem(KEY);
  } catch (error) {
    // A browser without storage still plans, it only forgets.
    console.warn("The plan is not kept:", error);
  }
}

/** What a deposit leaves after these payments, and whether it can come back. */
function leftover(left: bigint): string {
  const amount = `At least ${toBnb(left)} BNB is left`;
  return left < MAX_SPEND ? `${amount}, too little for another payment or a return` : `${amount}. It pays for later refills, or returns to you if you add a return address when you sign`;
}

function describe(state: WalletState | undefined): string {
  if (!state) return "Not checked, planned as empty";
  if (state.wei >= REFILL_BELOW) return "Has gas. Someone already funded it, and that stays public";
  if (state.wei > 0n || state.sent > 0) return "Low on gas and used before. Its first funder stays public";
  return "Empty and unused. Ready for a private start";
}

function WalletList({ wallets, reading }: { wallets: readonly Address[]; reading: Reading | null }): JSX.Element {
  return (
    <ul className="checked">
      {wallets.map((address, i) => {
        const state = reading?.wallets.get(address);
        return (
          <li key={address}>
            <b>Wallet {LETTERS[i]}</b>
            <a href={scanUrl("address", address)} rel="noreferrer"><code title={address}>{short(address)}</code></a>
            <span>{describe(state)}</span>
            {state && <output>{toBnb(state.wei).toFixed(4)} BNB</output>}
          </li>
        );
      })}
    </ul>
  );
}

function Result({ plan, reading, busy, fresh, onChange, onRead, onClear }: { plan: Plan; reading: Reading | null; busy: boolean; fresh: boolean; onChange: (plan: Plan) => void; onRead: () => void; onClear: () => void }): JSX.Element {
  const [copied, setCopied] = useState(COPY);
  const title = useRef<HTMLHeadingElement>(null);
  // The form is gone, so the keyboard continues from the result. A plan reopened on load leaves the page alone.
  useEffect(() => {
    if (fresh) title.current?.focus();
  }, [fresh]);
  const { wallets, deposit, seed, source } = plan;
  const start = new Map([...(reading?.wallets ?? [])].map(([address, { wei }]) => [address, wei]));
  const needy = wallets.filter((address) => (start.get(address) ?? 0n) < REFILL_BELOW);
  const empty = needy.length;
  const night = rehearse(wallets, seeded(seed), parseEther(deposit.toFixed(3)), start);
  const last = night.drops.at(-1);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(needy.join("\n"));
      setCopied("Copied");
    } catch (error) {
      console.warn(error);
      setCopied("Copying was blocked");
    }
    setTimeout(() => setCopied(COPY), 1800);
  };
  return (
    <>
      <section aria-labelledby="wallets-title">
        <div className="plan-head">
          <h2 id="wallets-title" tabIndex={-1} ref={title}>{source === "example" ? "Example wallets" : reading === null ? `${wallets.length} ${wallets.length === 1 ? "wallet" : "wallets"}, not checked` : `${empty} of ${wallets.length} ${wallets.length === 1 ? "wallet" : "wallets"} ${empty === 1 ? "needs" : "need"} gas`}</h2>
          <div>
            {source !== "example" && <button className="quiet" onClick={onRead} disabled={busy}><ArrowsClockwise size={18} weight="bold" aria-hidden="true" />{busy ? "Reading" : reading ? "Read again" : "Read balances"}</button>}
            <button className="quiet" onClick={onClear}><Trash size={18} weight="bold" aria-hidden="true" />{source === "example" ? "Use my wallets" : "Start over"}</button>
          </div>
        </div>
        <WalletList wallets={wallets} reading={reading} />
        <p className="fresh">{source === "example" ? "Made-up addresses, planned as empty" : reading ? `Read from BNB Chain at ${new Date(reading.at).toLocaleTimeString()}, block ${reading.block.toLocaleString("en")}` : "Balances not read"}</p>
      </section>
      {empty === 0 ? (
        <p className="done" role="status"><strong>Nothing to pay right now</strong>Every wallet has gas. The keeper would wait until one falls below {toBnb(REFILL_BELOW)} BNB</p>
      ) : (
        <section aria-labelledby="night-title">
          <div className="plan-head"><h2 id="night-title">One way the payments could go</h2></div>
          <div className="plan">
            <div className="plan-bar">
              <Range label="You deposit" shown={`${deposit.toFixed(3)} BNB`} min={LEAST_DEPOSIT} max={MAX_DEPOSIT} step={0.001} value={deposit} onChange={(value) => onChange({ ...plan, deposit: value })} />
              <button className="button second" onClick={() => onChange({ ...plan, seed: newSeed() })}><Shuffle size={18} weight="bold" aria-hidden="true" />Show another</button>
            </div>
            <div role="status" className="plan-sum">
              {last && <Swap id={`${last.at}-${deposit}`}><strong>{night.drops.length} of {empty} paid in {clock(last.at)}</strong><p>{night.drops.length < empty ? `Deposit ${suggest(empty).toFixed(3)} BNB to reach them all` : leftover(last.left)}</p></Swap>}
            </div>
            <Chart night={night} deposit={deposit} wallets={wallets} />
          </div>
          <p className="fresh">The keeper’s own planner on a simulated clock. The real waits are picked when it runs</p>
        </section>
      )}
      <section aria-labelledby="next-title">
        <div className="plan-head"><h2 id="next-title">Next, install the keeper</h2></div>
        <div className="next">
          <Start />
          <ol className="steps">
            <li><b>1</b>Run the line, then the start command it prints</li>
            <li><b>2</b><span>Connect a partner key. You make it at the <a href={PORTAL}>NEAR Intents portal</a></span></li>
            <li><b>3</b>Paste your wallets and sign the rules with a passkey</li>
            <li><b>4</b>Deposit about {Math.max(deposit, suggest(empty)).toFixed(3)} BNB, or the minimum it shows</li>
            <li><b>5</b>Turn the keeper on</li>
            {source !== "example" && empty > 0 && <li><button className="button second" onClick={() => void copy()}>{copied === "Copied" ? <Check size={18} weight="bold" aria-hidden="true" /> : <Copy size={18} weight="bold" aria-hidden="true" />}<span role="status">{copied}</span></button></li>}
          </ol>
        </div>
      </section>
    </>
  );
}

export function PlanPage(): JSX.Element {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  /** Until the script runs, the browser itself would send the form, so its buttons wait. */
  const [ready, setReady] = useState(false);
  /** The visitor made or cleared this plan just now, in contrast to one reopened from last time. */
  const [fresh, setFresh] = useState(false);

  /** It has no name, so its text can never end up in the address of a request. */
  const field = useRef<HTMLTextAreaElement>(null);

  const read = async (wallets: Address[]): Promise<Reading | null> => {
    setBusy(true);
    setProblem("");
    try {
      const fresh = await readWallets(wallets);
      setReading(fresh);
      return fresh;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The balances could not be read");
      return null;
    } finally {
      setBusy(false);
    }
  };
  const change = (next: Plan | null): void => {
    keep(next);
    setPlan(next);
  };
  useEffect(() => {
    setReady(true);
    const before = saved();
    if (!before) return;
    setPlan(before);
    if (before.source === "chain") void read(before.wallets);
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const submitter = event.nativeEvent instanceof SubmitEvent ? event.nativeEvent.submitter : null;
    const check = submitter?.getAttribute("value") !== "unchecked";
    const lines = (field.current?.value ?? "").split(/[\s,]+/).filter(Boolean);
    let wallets: Address[];
    try {
      if (lines.length === 0) throw new RangeError("Paste at least one address");
      wallets = parseWallets(lines);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Check the addresses");
      return;
    }
    const live = check ? await read(wallets) : null;
    if (check && !live) return;
    const empty = wallets.filter((address) => (live?.wallets.get(address)?.wei ?? 0n) < REFILL_BELOW).length;
    setProblem("");
    setFresh(true);
    change({ wallets, deposit: suggest(empty), seed: newSeed(), source: check ? "chain" : "unchecked" });
  };
  const readAgain = async (): Promise<void> => {
    if (plan && await read(plan.wallets)) change({ ...plan, source: "chain" });
  };
  const clear = (): void => {
    setFresh(true);
    change(null);
    setReading(null);
    setProblem("");
  };
  const example = (): void => {
    const wallets = EXAMPLE_WALLETS.slice(0, 3);
    setProblem("");
    setFresh(true);
    change({ wallets, deposit: suggest(wallets.length), seed: 11, source: "example" });
  };

  return (
    <>
      <a className="skip" href="#plan">Skip to content</a>
      <header><div className="wrap"><a href="./" className="brand"><Mark />Nofunder</a><p className="here"><a href="./guide.html">Guide</a></p></div></header>
      <main className="planner" id="plan" data-empty={!plan || undefined}>
        <div className="wrap">
        <h1>Plan gas for your new wallets</h1>
        {!plan && (
          <form className="setup" onSubmit={(event) => void submit(event)} noValidate>
            <label htmlFor="own-wallets">Paste up to {MAX_WALLETS} new wallet addresses, one per line</label>
            <textarea id="own-wallets" ref={field} autoFocus={fresh} rows={5} spellCheck={false} autoComplete="off" autoCapitalize="none" placeholder="0x…" aria-describedby="own-problem own-note" aria-invalid={problem !== ""} />
            <p className="problem" id="own-problem" role="alert">{problem}</p>
            <div className="controls">
              <button className="button" value="chain" disabled={busy || !ready}>{busy ? "Reading BNB Chain" : "Check and plan"}</button>
              <button className="quiet" value="unchecked" disabled={busy || !ready}>Plan without checking</button>
              <button type="button" className="quiet" onClick={example} disabled={busy || !ready}>Show an example</button>
            </div>
            <p id="own-note">Checking asks a public BNB Chain node for the balances, so that node sees these addresses together. Nothing goes to us, and no key is needed</p>
          </form>
        )}
        {plan && <p className="problem" role="alert">{problem}</p>}
        {plan && <Result plan={plan} reading={reading} busy={busy} fresh={fresh} onChange={change} onRead={() => void readAgain()} onClear={clear} />}
        </div>
        {!plan && <img src="./station/night-0.webp" alt="" width={2560} height={1024} />}
      </main>
      <Footer />
    </>
  );
}
