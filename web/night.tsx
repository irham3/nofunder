import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type JSX, type ReactNode } from "react";
import { clock, EXAMPLE_NIGHT, LETTERS } from "./rehearsal.ts";
import type { Station } from "./scene/station.ts";
import { NIGHT, nightClock, nightState, nightView, type Layout } from "./scene/state.ts";
import { Logo, Mark, Swap } from "./ui.tsx";
import { isNarrow, prefersCalm, useStation } from "./use-station.ts";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface Line {
  /** The scroll position at which the line is written. */
  from: number;
  time?: string;
  text: string;
  amount?: string;
  drop?: boolean;
}
const DROPS = EXAMPLE_NIGHT.map(({ index, at }, order) => ({
  letter: LETTERS[index] ?? "?",
  time: clock(at),
  start: NIGHT.drop(order),
  waited: Math.round((at - (EXAMPLE_NIGHT[order - 1]?.at ?? 0)) / 60_000),
}));
const KEEPER: readonly Line[] = [
  { from: 0, text: "Rules signed, waiting for your deposit" },
  { from: NIGHT.arrived, time: "0m", text: "Deposit of 0.01 BNB arrived" },
  ...DROPS.flatMap(({ letter, time, start, waited }, order) => [
    { from: order === 0 ? NIGHT.wait + 0.03 : start - 0.03, text: `Waiting ${waited} minutes, picked at random` },
    { from: start + 0.02, time, text: `Wallet ${letter} is empty, sending 0.002 BNB` },
  ]),
  { from: NIGHT.end + 0.02, text: "Every wallet has gas, so it stops" },
];
const PUBLIC: readonly Line[] = [
  { from: NIGHT.arrived, time: "0m", text: "Your main wallet to NEAR Intents", amount: "0.0100" },
  ...DROPS.map(({ letter, time, start }) => ({ from: start + 0.1, time, text: `NEAR Intents to wallet ${letter}`, amount: "0.0020", drop: true })),
];
const STEPS = [
  { from: 0, text: "You deposit once. It lands in a private balance held by NEAR Intents" },
  { from: NIGHT.wait, text: "Nofunder waits a random time, so the clock says less about you" },
  ...DROPS.map(({ letter, start }, order) => ({ from: start, text: `Nofunder fuels wallet ${letter}${order === 0 ? ", chosen at random" : ""}. The public sees the route pay, not you` })),
  { from: NIGHT.end, text: "Three new wallets have gas. None of them was paid by your main wallet" },
];
const written = (lines: readonly Line[], progress: number): number => lines.filter((line) => line.from <= progress).length;
/** Only what the page shows, so scrolling redraws the words when they change and not on every frame. */
const wordsAt = (progress: number) => ({
  time: clock(nightClock(progress)),
  step: STEPS.findLastIndex((step) => step.from <= progress),
  keeper: written(KEEPER, progress),
  open: written(PUBLIC, progress),
});
type Words = ReturnType<typeof wordsAt>;
const same = (a: Words, b: Words): boolean => a.time === b.time && a.step === b.step && a.keeper === b.keeper && a.open === b.open;
const FITS = 4;

function Log({ title, lines, count }: { title: ReactNode; lines: readonly Line[]; count: number }): JSX.Element {
  return (
    <div className="log">
      <h3>{title}</h3>
      <ol>
        <AnimatePresence initial={false} mode="popLayout">
          {lines.slice(Math.max(0, count - FITS), count).map(({ from, time, text, amount, drop }) => (
            <motion.li key={from} layout="position" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.28 }} data-drop={drop}>
              <time>{time}</time><span>{text}</span>{amount && <b>{amount}</b>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </div>
  );
}

const wide = (): Layout => "wide";

/** One night of the keeper, played by the scroll bar. */
export function Night({ paused }: { paused: boolean }): JSX.Element {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const logs = useRef<HTMLDivElement>(null);
  // Without a script, and with reduced motion, the page shows how the night ends.
  const progress = useRef(1);
  const [words, setWords] = useState(() => wordsAt(1));

  const draw = (station: Station): void => {
    if (!stage.current || !head.current || !logs.current) return;
    const { clientWidth: width, clientHeight: height } = stage.current;
    station.setView(nightView(progress.current, { width, height, top: head.current.offsetTop + head.current.offsetHeight, bottom: logs.current.offsetTop, narrow: isNarrow() }));
    station.set(nightState(progress.current));
  };
  const { canvas, station, live } = useStation({ paused, layout: wide, place: draw, ready: draw });

  useGSAP(() => {
    if (prefersCalm()) return;
    const follow = ({ progress: at }: ScrollTrigger): void => {
      progress.current = at;
      if (station.current) draw(station.current);
      const next = wordsAt(at);
      setWords((old) => (same(old, next) ? old : next));
    };
    ScrollTrigger.create({ trigger: root.current, start: () => `top ${document.querySelector("header")?.offsetHeight ?? 0}`, end: "bottom bottom", onUpdate: follow, onRefresh: follow });
  }, { scope: root });

  const step = STEPS[words.step] ?? STEPS[0];
  return (
    <section className="night" id="how" ref={root} aria-labelledby="how-title">
      <div className="stage" ref={stage}>
        <canvas ref={canvas} aria-hidden="true" hidden={!live} />
        <div className="wrap stage-in">
          <div className="stage-head" ref={head}>
            <div>
              <h2 id="how-title">One deposit in, separate payments out</h2>
              <Swap id={String(words.step)} className="step"><p>{step?.text}</p></Swap>
            </div>
            <p className="clock"><b>{words.time}</b><span>after your deposit</span></p>
          </div>
          <div className="logs" ref={logs}>
            {!live && <img className="still" src="./station-nofunder.jpg" alt="" loading="lazy" />}
            <Log title={<><Mark />Keeper, on your computer</>} lines={KEEPER} count={words.keeper} />
            <Log title={<><Logo of="bnb" />Public on BNB Chain</>} lines={PUBLIC} count={words.open} />
          </div>
        </div>
      </div>
    </section>
  );
}
