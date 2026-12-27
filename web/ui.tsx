import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Component, useId, type InputHTMLAttributes, type JSX, type ReactNode } from "react";

export const REPO = "https://github.com/irham3/nofunder";
export const PORTAL = "https://partners.near-intents.org/";
/** Shown in place of a page that broke, since a blank one says nothing. */
export class Recovery extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }
  override componentDidCatch(error: unknown): void {
    console.error(error);
  }
  override render(): ReactNode {
    if (!this.state.broken) return this.props.children;
    return <main className="planner"><div className="wrap" role="alert"><h1>This page broke</h1><p>Reload it to go on from where you were. What was saved is still there</p><button className="button big" onClick={() => location.reload()}>Reload the page</button></div></main>;
  }
}

export const DOWNLOAD = `${REPO}/releases/latest/download`;
export type System = "macos" | "linux" | "windows";
const SHELL_LINE = `curl -fsSL ${DOWNLOAD}/install.sh | sh`;
export const INSTALL: Record<System, string> = { macos: SHELL_LINE, linux: SHELL_LINE, windows: `irm ${DOWNLOAD}/install.ps1 | iex` };
export const prefersCalm = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Files in the public folder, because the page's security policy blocks the data URLs a bundler would make of them. */
export const LOGO = { bnb: "./brand/partners/bnb-chain-symbol.svg", near: "./brand/partners/near-intents-icon.png" } as const;
const EASE = [0.2, 0.7, 0.2, 1] as const;

/** Always beside the brand's name, so the picture itself stays silent. */
export const Logo = ({ of }: { of: keyof typeof LOGO }): JSX.Element => <img className="logo" src={LOGO[of]} alt="" width={96} height={96} />;

export const Mark = (): JSX.Element => (
  <svg viewBox="0 0 32 32" aria-hidden="true" className="mark">
    <path d="M16 2.5c3.4 6.2 9.6 10.6 9.6 17.1a9.6 9.6 0 0 1-19.2 0C6.4 13.1 12.6 8.7 16 2.5z" fill="#f1f3f5" />
    <path d="M8.9 19.6h14.2a7.1 7.1 0 0 1-14.2 0z" fill="#ff7a1a" />
  </svg>
);

/** Old words leave before new ones arrive. */
export function Swap({ id, delay = 0, className, children }: { id: string; delay?: number; className?: string; children: ReactNode }): JSX.Element {
  const calm = useReducedMotion();
  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.26, ease: EASE } }} exit={{ opacity: 0, y: -5, transition: { duration: 0.13, delay: calm ? 0 : delay } }}>
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

interface SegmentsProps<T extends string> {
  legend: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (value: T) => void;
}

/** One choice out of two or three, with a plate that slides to it. */
export function Segments<T extends string>({ legend, options, value, onChange }: SegmentsProps<T>): JSX.Element {
  const name = useId();
  return (
    <fieldset className="segments">
      <legend>{legend}</legend>
      {options.map(([option, label]) => (
        <label key={option}>
          <input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} />
          {option === value && <motion.i layoutId={name} layoutDependency={value} transition={{ duration: 0.32, ease: EASE }} />}
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}

interface RangeProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  label: string;
  shown: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

export function Range({ label, shown, value, onChange, ...limits }: RangeProps): JSX.Element {
  const id = useId();
  const filled = limits.max > limits.min ? (value - limits.min) / (limits.max - limits.min) : 1;
  return (
    <div className="range">
      <label htmlFor={id}>{label} <output>{shown}</output></label>
      <input {...limits} id={id} type="range" value={value} aria-valuetext={shown} onChange={(event) => onChange(event.target.valueAsNumber)} style={{ "--filled": `${filled * 100}%` }} />
    </div>
  );
}
