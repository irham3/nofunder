import { motion } from "motion/react";
import { useEffect, useRef, useState, type JSX } from "react";
import type { Address } from "viem";
import { parseEther } from "viem/utils";
import { MAX_SPEND, MAX_WALLETS } from "../src/core/policy.ts";
import { clock, LETTERS, toBnb, type Rehearsal } from "./rehearsal.ts";

export const MAX_DEPOSIT = 0.014;
/** The chart grows in steps, so a small deposit still fills it. */
const SCALES = [0.005, 0.01, MAX_DEPOSIT];
const GRID = [0, 0.002, 0.004, 0.008, 0.012];
const HOUR = 3_600_000;
const GLIDE = { duration: 0.55, ease: [0.2, 0.7, 0.2, 1] } as const;
const LEAST = toBnb(MAX_SPEND);

/** The private balance over the night. It always has the same number of steps, so one night can move into the next. */
export function Chart({ night, deposit, wallets }: { night: Rehearsal; deposit: number; wallets: readonly Address[] }): JSX.Element {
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
  const tallest = SCALES.find((most) => deposit <= most) ?? MAX_DEPOSIT;
  const y = (bnb: number): number => bottom - ((bottom - top) * bnb) / tallest;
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
        {GRID.filter((bnb) => bnb <= tallest && (tallest < 0.01 || bnb !== 0.002)).map((bnb) => <g key={bnb}><line className="grid" x1={left} x2={right} y1={y(bnb)} y2={y(bnb)} /><text x={left - 10} y={y(bnb) + 4} textAnchor="end">{bnb}</text></g>)}
        {Array.from({ length: hours + 1 }, (_, hour) => <text key={hour} x={x(hour * HOUR)} y={height - 6} textAnchor={hour === hours ? "end" : "middle"}>{hour}h</text>)}
        <motion.path fill="url(#balance)" initial={false} animate={{ d: `${line} L${right} ${bottom} L${left} ${bottom} Z` }} transition={GLIDE} />
        <motion.path className="balance" initial={false} animate={{ d: line }} transition={GLIDE} />
        <line className="least" x1={left} x2={right} y1={y(LEAST)} y2={y(LEAST)} />
        {marks.map((mark, i) => (
          <motion.g key={i} className="drop" initial={false} animate={{ x: mark.x }} transition={GLIDE}>
            <line x1="0" x2="0" y1={mark.before - 10} y2={mark.after} />
            <rect x="-13" y={mark.before - 36} width="26" height="26" rx="7" />
            <text className="letter" y={mark.before - 18}>{LETTERS[wallets.indexOf(mark.wallet)]}</text>
            <text className="when" y={mark.before - 43}>{clock(mark.at)}</text>
          </motion.g>
        ))}
        <text className="floor" x={right} y={y(LEAST) - 7} textAnchor="end">{small ? "too low to pay" : "too low for a payment"}</text>
      </svg>
    </div>
  );
}
