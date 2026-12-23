import { ArrowsClockwise } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { Slider } from "radix-ui";
import { useState, type FormEvent, type JSX } from "react";
import type { Address } from "viem";
import { parseEther } from "viem/utils";
import { buildPolicy, MAX_SPEND, parseWallets } from "../src/core/policy.ts";
import { Car } from "./art.tsx";
import { clock, EXAMPLE_WALLETS, LETTERS, rehearse, toBnb, type Rehearsal } from "./rehearsal.ts";
import { press } from "./ui.tsx";

interface Setup {
  wallets: readonly Address[];
  count: number;
  deposit: number;
}
const START: Setup = { wallets: EXAMPLE_WALLETS, count: 4, deposit: 0.01 };
const play = ({ wallets, count, deposit }: Setup, random: () => number): Rehearsal =>
  rehearse(wallets.slice(0, count), random, parseEther(deposit.toFixed(4)));

/** The same first day for everyone, so the page can be drawn before its script runs. */
function firstDay(): Rehearsal {
  let seed = 11;
  return play(START, () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
}

function summary({ drops, stopped }: Rehearsal, deposit: number): string {
  if (drops.length === 0) return `No drop fits: each one can cost up to ${toBnb(MAX_SPEND)} BNB`;
  const left = toBnb(drops.at(-1)?.left ?? parseEther(deposit.toFixed(4)));
  return `Simulated: ${drops.length} ${drops.length === 1 ? "drop" : "drops"} of 0.002 BNB, at least ${left} BNB left, then it stops because ${stopped}`;
}

interface DialProps {
  id: string;
  name: string;
  shown: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}
function Dial({ id, name, shown, min, max, step, value, onChange }: DialProps): JSX.Element {
  return (
    <div className="day-set">
      <span id={id} className="day-label">{name} <b>{shown}</b></span>
      <Slider.Root className="slider" min={min} max={max} step={step} value={[value]} onValueChange={([next = value]) => onChange(next)}>
        <Slider.Track className="track"><Slider.Range className="range" /></Slider.Track>
        <Slider.Thumb className="thumb" aria-labelledby={id} />
      </Slider.Root>
    </div>
  );
}

export function Day(): JSX.Element {
  const [setup, setSetup] = useState(START);
  const [day, setDay] = useState(() => ({ id: 0, ...firstDay() }));
  const [problem, setProblem] = useState("");
  const { wallets, count, deposit } = setup;
  const update = (change: Partial<Setup>): void => {
    const next = { ...setup, ...change };
    setSetup(next);
    setDay({ id: day.id + 1, ...play(next, Math.random) });
  };
  const useOwn = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    try {
      const own = parseWallets(String(new FormData(event.currentTarget).get("wallets")).split(/\s+/).filter(Boolean));
      setProblem("");
      update({ wallets: own, count: own.length });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Check the addresses");
    }
  };
  const end = (day.drops.at(-1)?.at ?? 1) * 1.04;
  return (
    <section className="day" id="try" aria-labelledby="day-title">
      <div className="day-top">
        <div>
          <h2 id="day-title">No two days look alike</h2>
          <p>Each wallet is fuelled at a random time after your deposit. This runs the real planner with a made-up clock</p>
        </div>
        <Dial id="count" name="New wallets" shown={String(count)} min={1} max={wallets.length} step={1} value={count} onChange={(value) => update({ count: value })} />
        <Dial id="dep" name="You deposit" shown={`${deposit.toFixed(3)} BNB`} min={0.002} max={0.014} step={0.002} value={deposit} onChange={(value) => update({ deposit: value })} />
        <motion.button {...press} className="grade ink" onClick={() => update({})}><ArrowsClockwise size={22} weight="bold" />Another day</motion.button>
      </div>
      <ol className="road" aria-label="Simulated drops, by time after the deposit">
        {day.drops.map((drop, i) => {
          const letter = LETTERS[wallets.indexOf(drop.wallet)] ?? "?";
          return (
            <li key={`${day.id}-${drop.wallet}`} style={{ "--at": drop.at / end }} data-lane={i % 2}>
              <motion.div initial={day.id === 0 ? false : { x: -260 }} animate={{ x: 0 }} transition={{ type: "spring", stiffness: 90, damping: 17, delay: i * 0.09 }}><Car letter={letter} fuel={1} /></motion.div>
              <time>after {clock(drop.at)}</time>
            </li>
          );
        })}
      </ol>
      <p className="day-end" role="status">{summary(day, deposit)}</p>
      <details className="own">
        <summary>Use your own addresses and read the exact rules</summary>
        <div className="own-grid">
          <form onSubmit={useOwn} noValidate>
            <label htmlFor="own-wallets">Up to 5 new wallets, one per line. They stay in this browser</label>
            <textarea id="own-wallets" name="wallets" rows={5} spellCheck={false} autoComplete="off" defaultValue={EXAMPLE_WALLETS.slice(0, 3).join("\n")} aria-describedby="own-problem" aria-invalid={problem !== ""} />
            <p id="own-problem" className="problem" role="alert">{problem}</p>
            <motion.button {...press} type="submit" className="grade ink">Plan these wallets</motion.button>
          </form>
          <pre tabIndex={0} aria-label="The rules your passkey would sign"><code>{JSON.stringify(buildPolicy(wallets.slice(0, count)), null, 2)}</code></pre>
        </div>
      </details>
    </section>
  );
}
