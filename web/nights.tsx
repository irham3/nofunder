import { CaretDown, Shuffle } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent, type JSX } from "react";
import type { Address } from "viem";
import { parseEther } from "viem/utils";
import { buildPolicy, MAX_SPEND, MAX_WALLETS, parseWallets } from "../src/core/policy.ts";
import { clock, EXAMPLE_WALLETS, LETTERS, rehearse, seeded, toBnb, type Rehearsal } from "./rehearsal.ts";
import { Range, Swap } from "./ui.tsx";

interface Setup {
  wallets: readonly Address[];
  count: number;
  deposit: number;
}
const START: Setup = { wallets: EXAMPLE_WALLETS, count: 4, deposit: 0.01 };
const MAX_DEPOSIT = 0.014;
const play = ({ wallets, count, deposit }: Setup, random: () => number): Rehearsal => rehearse(wallets.slice(0, count), random, parseEther(deposit.toFixed(4)));

const HOUR = 3_600_000;
const GLIDE = { duration: 0.55, ease: [0.2, 0.7, 0.2, 1] } as const;
const LEAST = toBnb(MAX_SPEND);

/** The private balance over the night. It always has the same number of steps, so one night can move into the next. */
function Chart({ night, deposit, wallets }: { night: Rehearsal; deposit: number; wallets: readonly Address[] }): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 1160, height: 336 });
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const small = width < 600;
  const [left, right, top, bottom] = [small ? 48 : 64, width - 14, 56, height - 30];
  const hours = Math.max(2, Math.ceil(((night.drops.at(-1)?.at ?? 0) + HOUR / 4) / HOUR));
  const x = (at: number): number => left + ((right - left) * at) / (hours * HOUR);
  const y = (bnb: number): number => bottom - ((bottom - top) * bnb) / MAX_DEPOSIT;
  const marks = night.drops.map((drop, i) => ({ ...drop, x: x(drop.at), before: y(toBnb(night.drops[i - 1]?.left ?? parseEther(deposit.toFixed(4)))), after: y(toBnb(drop.left)) }));
  const end = marks.at(-1)?.after ?? y(deposit);
  const steps = Array.from({ length: MAX_WALLETS }, (_, i) => {
    const mark = marks[i];
    return mark ? `L${mark.x} ${mark.before} L${mark.x} ${mark.after}` : `L${right} ${end} L${right} ${end}`;
  });
  const line = `M${left} ${y(deposit)} ${steps.join(" ")} L${right} ${end}`;
  return (
    <div className="chart" ref={box}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Private balance over the night. ${marks.map((mark) => `Wallet ${LETTERS[wallets.indexOf(mark.wallet)] ?? "?"} is fuelled after ${clock(mark.at)}`).join(". ")}`}>
        <defs><linearGradient id="balance" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#5b6169" stopOpacity=".55" /><stop offset="1" stopColor="#5b6169" stopOpacity=".06" /></linearGradient></defs>
        {[0, 0.004, 0.008, 0.012].map((bnb) => <g key={bnb}><line className="grid" x1={left} x2={right} y1={y(bnb)} y2={y(bnb)} /><text x={left - 10} y={y(bnb) + 4} textAnchor="end">{bnb}</text></g>)}
        {Array.from({ length: hours + 1 }, (_, hour) => <text key={hour} x={x(hour * HOUR)} y={height - 6} textAnchor={hour === hours ? "end" : "middle"}>{hour}h</text>)}
        <motion.path fill="url(#balance)" initial={false} animate={{ d: `${line} L${right} ${bottom} L${left} ${bottom} Z` }} transition={GLIDE} />
        <motion.path className="balance" initial={false} animate={{ d: line }} transition={GLIDE} />
        <line className="least" x1={left} x2={right} y1={y(LEAST)} y2={y(LEAST)} />
        <text x={left + 8} y={y(LEAST) + 17}>{small ? "too low for a drop" : "below this line the balance is too low for a drop"}</text>
        {marks.map((mark, i) => (
          <motion.g key={i} className="drop" initial={false} animate={{ x: mark.x }} transition={GLIDE}>
            <line x1="0" x2="0" y1={mark.before - 10} y2={mark.after} />
            <rect x="-13" y={mark.before - 36} width="26" height="26" rx="7" />
            <text className="letter" y={mark.before - 18}>{LETTERS[wallets.indexOf(mark.wallet)]}</text>
            <text className="when" y={mark.before - 43}>{clock(mark.at)}</text>
          </motion.g>
        ))}
      </svg>
    </div>
  );
}

export function Nights(): JSX.Element {
  const [setup, setSetup] = useState(START);
  // The same first night for everyone, so the page can be drawn before its script runs.
  const [night, setNight] = useState(() => play(START, seeded(11)));
  const [problem, setProblem] = useState("");
  const { wallets, count, deposit } = setup;
  const update = (change: Partial<Setup>): void => {
    const next = { ...setup, ...change };
    setSetup(next);
    setNight(play(next, Math.random));
  };
  const planOwn = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    try {
      const own = parseWallets(String(new FormData(event.currentTarget).get("wallets")).split(/\s+/).filter(Boolean));
      setProblem("");
      update({ wallets: own, count: own.length });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Check the addresses");
    }
  };
  const last = night.drops.at(-1);
  return (
    <section className="nights" id="try" aria-labelledby="try-title">
      <div className="wrap">
        <div className="head">
          <h2 id="try-title">No two nights look alike</h2>
          <p>The keeper waits 20 to 90 minutes before each drop and picks the next empty wallet at random. This is its real planner on a simulated clock</p>
        </div>
        <div className="plan">
          <div className="plan-bar">
            <Range label="New wallets" shown={String(count)} min={1} max={wallets.length} value={count} disabled={wallets.length === 1} onChange={(value) => update({ count: value })} />
            <Range label="You deposit" shown={`${deposit.toFixed(3)} BNB`} min={0.002} max={MAX_DEPOSIT} step={0.002} value={deposit} onChange={(value) => update({ deposit: value })} />
            <button className="button" onClick={() => update({})}><Shuffle size={18} weight="bold" aria-hidden="true" />Plan another night</button>
          </div>
          <div role="status" className="plan-sum">
            {last ? (
              <Swap id={`${last.at}-${count}-${deposit}`}><strong>{night.drops.length} of {count} {count === 1 ? "wallet" : "wallets"} fuelled in {clock(last.at)}</strong><p>At least {toBnb(last.left)} BNB stays in your balance. It stops because {night.stopped}</p></Swap>
            ) : (
              <Swap id="none"><strong>No drop fits this deposit</strong><p>Each one can cost up to {LEAST} BNB with its fee</p></Swap>
            )}
          </div>
          <Chart night={night} deposit={deposit} wallets={wallets} />
          <details className="own">
            <summary>Use my own addresses and read the full rules<CaretDown size={16} weight="bold" aria-hidden="true" /></summary>
            <div className="own-in">
              <form onSubmit={planOwn} noValidate>
                <label htmlFor="own-wallets">Up to {MAX_WALLETS} new wallets, one per line. They stay in this browser</label>
                <textarea id="own-wallets" name="wallets" rows={5} spellCheck={false} autoComplete="off" defaultValue={EXAMPLE_WALLETS.slice(0, 3).join("\n")} aria-describedby="own-problem" aria-invalid={problem !== ""} />
                <button className="button">Plan these wallets</button>
                <p id="own-problem" role="alert">{problem}</p>
              </form>
              <pre tabIndex={0} aria-label="The full rules your passkey would sign for these wallets"><code>{JSON.stringify(buildPolicy(wallets.slice(0, count)), null, 2)}</code></pre>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
