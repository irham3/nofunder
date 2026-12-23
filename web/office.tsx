import { ArrowsClockwise, Coins, Fingerprint, X } from "@phosphor-icons/react";
import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { Dialog, Switch } from "radix-ui";
import { useEffect, useState, type JSX, type ReactNode } from "react";
import { parseEther } from "viem/utils";
import { planDrop } from "../src/core/planner.ts";
import { DAILY_DROPS, DROP, MAX_SPEND, REFILL_BELOW } from "../src/core/policy.ts";
import { Car } from "./art.tsx";
import { Live } from "./keeper.tsx";
import { EXAMPLE_WALLETS, LETTERS, short, toBnb, type Drop } from "./rehearsal.ts";
import { press } from "./ui.tsx";

export interface Listed { address: string; wei: bigint; href?: string }
export interface Entry { id: string | number; content: ReactNode }
const FULL_TANK = 0.01;

function Gauge({ wei }: { wei: bigint | null }): JSX.Element {
  const bnb = wei === null ? 0 : toBnb(wei);
  return (
    <div className="gauge">
      <span>Private balance</span>
      <svg viewBox="0 0 240 150" role="img" aria-label={wei === null ? "Private balance unknown" : `Private balance: ${bnb} BNB`}>
        <path d="M10 140a110 110 0 0 1 220 0z" fill="#fff6e0" stroke="#161511" strokeWidth="8" />
        <path d="M34 134a86 86 0 0 1 14-46" fill="none" stroke="#c2321b" strokeWidth="13" />
        <path d="M50 85a86 86 0 0 1 156 49" fill="none" stroke="#0f5c60" strokeWidth="13" />
        <path className="needle" style={{ "--turn": `${Math.min(bnb / FULL_TANK, 1) * 160 - 80}deg` }} d="M116 136 120 50l4 86z" fill="#161511" stroke="#161511" strokeWidth="3" />
        <circle cx="120" cy="136" r="11" fill="#161511" />
      </svg>
      <strong>{wei === null ? "unknown" : <><NumberFlow value={bnb} format={{ minimumFractionDigits: 4, maximumFractionDigits: 6 }} /> BNB</>}</strong>
    </div>
  );
}

/** The keeper's one screen: wallets on top, balance, controls and log below. */
export function Room({ wallets, tank, controls, entries }: { wallets: readonly Listed[]; tank: bigint | null; controls: ReactNode; entries: readonly Entry[] }): JSX.Element {
  return (
    <div className="room">
      <div className="window">
        {wallets.length === 0 && <p>No wallets listed yet</p>}
        <ul>
          {wallets.map(({ address, wei, href }, i) => (
            <li key={address}>
              <Car letter={LETTERS[i] ?? "?"} fuel={wei >= REFILL_BELOW ? 1 : 0} />
              {href ? <a href={href} rel="noreferrer"><code title={address}>{short(address)}</code></a> : <code>{short(address)}</code>}
              <span className="gas" data-full={wei >= REFILL_BELOW || undefined}><i /><b><NumberFlow value={toBnb(wei)} format={{ minimumFractionDigits: 3, maximumFractionDigits: 5 }} /> BNB</b></span>
            </li>
          ))}
        </ul>
      </div>
      <div className="desk">
        <Gauge wei={tank} />
        <div className="lever">{controls}</div>
        <div className="logbook">
          <h3>Logbook</h3>
          <ol aria-live="polite">{entries.slice(0, 5).map((e) => <motion.li layout="position" key={e.id} initial={{ x: 24 }} animate={{ x: 0 }}>{e.content}</motion.li>)}</ol>
        </div>
      </div>
    </div>
  );
}

export function KeeperSwitch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }): JSX.Element {
  return (
    <div className="run">
      <Switch.Root className="switch" checked={on} onCheckedChange={onChange} disabled={disabled} aria-labelledby="keeper-label"><Switch.Thumb className="knob" /></Switch.Root>
      <span id="keeper-label">{label}</span>
    </div>
  );
}

function SignDemo({ onSign }: { onSign: () => void }): JSX.Element {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild><motion.button {...press} className="grade red"><Fingerprint size={24} weight="bold" />Sign the rules</motion.button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content className="clip" asChild aria-describedby={undefined}>
          <motion.div initial={{ y: 60, rotate: -2 }} animate={{ y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 220, damping: 20 }}>
            <Dialog.Title>Rules for the pump</Dialog.Title>
            <dl><dt>Pays out</dt><dd>BNB only</dd><dt>To</dt><dd>Wallets A, B, C</dd><dt>Each payment</dt><dd>up to {toBnb(MAX_SPEND)} BNB</dd><dt>Each day</dt><dd>{DAILY_DROPS} payments</dd></dl>
            <Dialog.Close asChild><motion.button {...press} className="grade teal" onClick={onSign}><Fingerprint size={24} weight="bold" />Sign, demo</motion.button></Dialog.Close>
            <Dialog.Close className="menu" aria-label="Close"><X size={24} weight="bold" /></Dialog.Close>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const DEMO = EXAMPLE_WALLETS.slice(0, 3);
type Stage = "new" | "signed" | "funded";
const FIRST_ENTRY: Entry = { id: 0, content: "3 new wallets listed" };

function Demo(): JSX.Element {
  const [stage, setStage] = useState<Stage>("new");
  const [on, setOn] = useState(false);
  const [tank, setTank] = useState(0n);
  const [drops, setDrops] = useState<readonly Drop[]>([]);
  const [log, setLog] = useState<readonly Entry[]>([FIRST_ENTRY]);
  const note = (content: string): void => setLog((all) => [{ id: all.length, content }, ...all]);
  const wallets = DEMO.map((address) => ({ address, wei: drops.some((d) => d.wallet === address) ? DROP : 0n }));

  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => {
      const plan = planDrop({ balances: wallets, now: 1, nextAllowedAt: 0, available: tank, dropTimes: [], random: Math.random });
      if (plan.kind === "wait") {
        setOn(false);
        note("Every wallet has gas, resting");
        return;
      }
      const left = tank - MAX_SPEND;
      setDrops([...drops, { at: 0, wallet: plan.wallet, left }]);
      setTank(left);
      note(`0.002 BNB to wallet ${LETTERS[DEMO.indexOf(plan.wallet)] ?? "?"}`);
    }, 1500);
    return () => clearTimeout(timer);
  });

  const reset = (): void => {
    setStage("new");
    setOn(false);
    setTank(0n);
    setDrops([]);
    setLog([FIRST_ENTRY]);
  };
  const fill = (): void => {
    setStage("funded");
    setTank(parseEther("0.01"));
    note("0.01 BNB deposited");
  };
  const done = drops.length === DEMO.length;
  const controls = (
    <>
      {stage === "new" && <SignDemo onSign={() => { setStage("signed"); note("Rules signed"); }} />}
      {stage === "signed" && <motion.button {...press} className="grade red" onClick={fill}><Coins size={24} weight="bold" />Deposit 0.01 BNB</motion.button>}
      {stage === "funded" && <KeeperSwitch on={on} onChange={setOn} disabled={done} label={done ? "All fuelled" : on ? "Keeper on" : "Turn the keeper on"} />}
      <button className="again" onClick={reset} disabled={stage === "new"}><ArrowsClockwise size={18} weight="bold" />Start over</button>
    </>
  );
  return <Room wallets={wallets} tank={tank} controls={controls} entries={log} />;
}

export function Office(): JSX.Element {
  // The keeper only ever runs on the visitor's own machine, so no other host is asked for it.
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(location.hostname === "localhost"), []);
  return (
    <section className="office" id="office" aria-labelledby="office-title">
      <div className="office-head">
        <h2 id="office-title">{local ? "Your keeper" : "Try the keeper app"}</h2>
        {!local && <p>The keeper is a small program on your computer that watches the wallets and tops them up. This copy uses demo data and sends nothing</p>}
      </div>
      {local ? <Live /> : <Demo />}
    </section>
  );
}
