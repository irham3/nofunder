import { Check, Prohibit } from "@phosphor-icons/react";
import { motion, useAnimationControls } from "motion/react";
import { useState, type JSX } from "react";
import { ATTEMPTS, judge } from "./rehearsal.ts";
import { LOGO, press, Roll } from "./ui.tsx";

const DRIP = { rotate: [0, -10, -10, 0], transition: { duration: 0.9 } };
const SHAKE = { rotate: [0, 7, -7, 5, -5, 0], transition: { duration: 0.45 } };

export function Rules(): JSX.Element {
  const [index, setIndex] = useState(0);
  const nozzle = useAnimationControls();
  const attempt = ATTEMPTS[index];
  const verdict = attempt ? judge(attempt) : { ok: false, rule: "" };
  const ask = (next: number): void => {
    setIndex(next);
    const wanted = ATTEMPTS[next];
    if (wanted) void nozzle.start(judge(wanted).ok ? DRIP : SHAKE);
  };
  return (
    <section className="rules" id="rules" aria-labelledby="rules-title">
      <div className="awning" aria-hidden="true" />
      <div className="rules-ask">
        <h2 id="rules-title">The pump refuses what you did not sign</h2>
        <div className="asks" role="group" aria-label="Ask the pump for">
          {ATTEMPTS.map((a, i) => <motion.button {...press} key={a.label} aria-pressed={i === index} className="grade cream" onClick={() => ask(i)}>{a.label}</motion.button>)}
        </div>
        <p>You sign the limits once with a passkey. NEAR checks them on every payment, even if someone steals the program that sends it</p>
      </div>
      <div className="bigpump" data-ok={verdict.ok}>
        <svg viewBox="0 0 420 600" aria-hidden="true">
          <ellipse cx="190" cy="586" rx="180" ry="14" fill="#0a4447" />
          <circle cx="180" cy="72" r="66" fill="#fff6e0" /><circle cx="180" cy="72" r="54" fill="#161511" stroke="#c2321b" strokeWidth="9" />
          <image href={LOGO.bnb} x="150" y="42" width="60" height="60" />
          <rect x="52" y="140" width="256" height="436" rx="26" fill="#161511" /><rect x="40" y="136" width="280" height="38" rx="19" fill="#c2321b" />
          <rect x="30" y="560" width="300" height="26" rx="10" fill="#fff6e0" />
          <rect x="74" y="198" width="212" height="172" rx="12" fill="#fff6e0" />
          <path d="M96 404h168M96 428h168" stroke="#3a3830" strokeWidth="9" strokeLinecap="round" />
          <image href={LOGO.near} x="74" y="466" width="54" height="54" />
          <text x="140" y="487" fontSize="20" fontWeight="700" fill="#fff6e0">Checked by</text><text x="140" y="513" fontSize="22" fontWeight="900" fill="#fff6e0">NEAR Intents</text>
          <path d="M308 236h46q50 0 50 50v258q0 22-13 0" fill="none" stroke="#e8a13a" strokeWidth="13" strokeLinecap="round" />
        </svg>
        <motion.svg className="nozzle" viewBox="0 0 120 120" animate={nozzle} aria-hidden="true">
          <path d="M14 40 66 30q18-3 22 14l12 58q2 12-10 14t-15-10L66 66 18 58z" fill={verdict.ok ? "#e8a13a" : "#c2321b"} stroke="#161511" strokeWidth="5" /><path d="M0 42h20v14H0z" fill="#fff6e0" />
        </motion.svg>
        <div className="screen" role="status">
          <Roll id={`${index}`}>{verdict.ok ? <><Check size={26} weight="bold" />Paid</> : <><Prohibit size={26} weight="bold" />Refused</>}</Roll>
          <small>{verdict.rule}</small>
        </div>
      </div>
    </section>
  );
}
