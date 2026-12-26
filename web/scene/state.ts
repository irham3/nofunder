import { EXAMPLE_NIGHT } from "../rehearsal.ts";

/** One value for each of the wallets A, B and C. */
export type Three = readonly [number, number, number];
export interface StationState {
  /** Roof lights. */
  power: number;
  /** 0 is dusk, 1 is night. */
  night: number;
  /** How full the private balance is. */
  level: number;
  /** The hose from your car to the private balance. */
  inlet: number;
  /** The lamps of your car. */
  you: number;
  /** Hoses from Nofunder's pumps. */
  drops: Three;
  /** Hoses straight from your car. */
  direct: Three;
}
/** Where the scene sits on its canvas, in CSS pixels. `unit` is the size of one metre. */
export interface View {
  x0: number;
  unit: number;
  ground: number;
  width: number;
  height: number;
}
export type Payer = "wallet" | "nofunder";
export type Layout = "wide" | "tall";

export const clamp = (value: number): number => Math.min(1, Math.max(0, value));
export const mix = (from: number, to: number, t: number): number => from + (to - from) * t;
export const ease = (t: number): number => t * t * (3 - 2 * t);
/** How far `t` has come between two moments, 0 to 1. */
export const between = (from: number, to: number, t: number): number => clamp((t - from) / (to - from));
const three = (value: (wallet: number) => number): Three => [value(0), value(1), value(2)];

/** The place of each wallet in the example night. */
const ORDER = three((wallet) => EXAMPLE_NIGHT.findIndex((drop) => drop.index === wallet));
const DROP_COST = 0.21;

export const PAID_BY: Record<Payer, StationState> = {
  nofunder: { power: 1, night: 0.12, level: 1 - 3 * DROP_COST, inlet: 1, you: 1, drops: [1, 1, 1], direct: [0, 0, 0] },
  wallet: { power: 0.1, night: 0.12, level: 0, inlet: 0, you: 1, drops: [0, 0, 0], direct: [1, 1, 1] },
};
/** Before the roof lights come on. */
export const CLOSED: StationState = { ...PAID_BY.nofunder, power: 0.15, drops: [0, 0, 0] };

/** The change from one payer to the other: the old hoses stop first, then the new ones run one by one. */
export function change(from: StationState, payer: Payer, t: number): StationState {
  const to = PAID_BY[payer];
  const direct = payer === "wallet";
  const start = (wallet: number): number => (direct ? 0.1 + wallet * 0.16 : 0.26 + (ORDER[wallet] ?? 0) * 0.17);
  const run = (wallet: number): number => ease(between(start(wallet), start(wallet) + 0.4, t));
  const stop = between(0, 0.16, t);
  return {
    night: to.night,
    you: to.you,
    power: mix(from.power, to.power, ease(between(0, 0.3, t))),
    level: mix(from.level, to.level, ease(between(0.05, 0.4, t))),
    inlet: mix(from.inlet, to.inlet, between(0, 0.3, t)),
    drops: three((w) => mix(from.drops[w] ?? 0, to.drops[w] ?? 0, direct ? stop : run(w))),
    direct: three((w) => mix(from.direct[w] ?? 0, to.direct[w] ?? 0, direct ? run(w) : stop)),
  };
}

/** Scroll positions in the pinned night: the wait starts, three drops, the end. */
const WAIT = 0.16;
const FIRST = 0.34;
const EACH = 0.16;
const END = FIRST + 3 * EACH;
export const NIGHT = { arrived: 0.06, wait: WAIT, end: END, drop: (order: number): number => FIRST + order * EACH } as const;

/** Milliseconds after the deposit. The clock runs while the keeper waits and stops while a wallet is fuelled. */
export function nightClock(progress: number): number {
  const times = [0, ...EXAMPLE_NIGHT.map((drop) => drop.at)];
  let now = 0;
  EXAMPLE_NIGHT.forEach((drop, order) => {
    const reached = NIGHT.drop(order);
    const from = order === 0 ? WAIT : reached - EACH * 0.25;
    if (progress >= from) now = mix(times[order] ?? 0, drop.at, between(from, reached, progress));
  });
  return now;
}

export function nightState(progress: number): StationState {
  const drops = three((wallet) => {
    const start = NIGHT.drop(ORDER[wallet] ?? 0);
    return ease(between(start + 0.02, start + 0.1, progress));
  });
  const used = (drops[0] + drops[1] + drops[2]) * DROP_COST;
  return {
    power: 1,
    night: mix(0.2, 1, between(WAIT, 0.66, progress)),
    inlet: ease(between(0.01, 0.1, progress)),
    level: Math.max(0, ease(between(0.05, 0.13, progress)) - used),
    you: progress < WAIT ? 1 : 0.12,
    drops,
    direct: [0, 0, 0],
  };
}

/** What the camera looks at: the middle of the picture and how many metres fit across it. */
interface Shot {
  at: number;
  centre: number;
  span: number;
}
const shots = (narrow: boolean): Shot[] => [
  narrow ? { at: 0, centre: -3.6, span: 9.6 } : { at: 0, centre: -3.1, span: 13 },
  narrow ? { at: 0.2, centre: 0.6, span: 12 } : { at: 0.2, centre: 1.5, span: 17.5 },
  ...EXAMPLE_NIGHT.map(({ index }, order) => ({ at: 0.4 + order * EACH, centre: 3.4 + index * 6, span: narrow ? 9 : 12.5 })),
  narrow ? { at: 0.9, centre: 9, span: 19.6 } : { at: 0.9, centre: 5.2, span: 27.6 },
];

interface Frame {
  width: number;
  height: number;
  /** The free band between the words above the scene and the panels below it. */
  top: number;
  bottom: number;
  narrow: boolean;
}
const ROOF = 5.2;

export function nightView(progress: number, { width, height, top, bottom, narrow }: Frame): View {
  const all = shots(narrow);
  const next = all.findIndex((shot) => shot.at > progress);
  const b = all.at(next);
  const a = next < 0 ? b : all[Math.max(0, next - 1)];
  if (!a || !b) return { x0: 0, unit: 1, ground: bottom, width, height };
  const t = a === b ? 0 : ease(clamp(((progress - a.at) / (b.at - a.at)) * 1.7 - 0.7));
  const span = 1 / mix(1 / a.span, 1 / b.span, t);
  const unit = Math.min(width / span, (bottom - top - 66) / ROOF);
  return { x0: width / 2 - mix(a.centre, b.centre, t) * unit, unit, ground: bottom - Math.min(40, unit * 0.5), width, height };
}
