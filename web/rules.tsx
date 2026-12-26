import { useState, type JSX } from "react";
import { formatEther, parseEther } from "viem/utils";
import { BNB, DAILY_DROPS, MAX_SPEND } from "../src/core/policy.ts";
import { EXAMPLE_POLICY, EXAMPLE_WALLETS, judge, LETTERS, STRANGER, type Rule } from "./rehearsal.ts";
import { Range, Swap } from "./ui.tsx";

type To = "listed" | "stranger";
const AMOUNTS = ["0.002", "0.01"] as const;
const TARGETS = [["listed", "Wallet B, on your list"], ["stranger", "A wallet you never listed"]] as const;
const WALLET_B = EXAMPLE_WALLETS[1] ?? STRANGER;

interface PolicyLine {
  text: string;
  note?: string;
  rule?: Rule | "wallet";
}
const each = EXAMPLE_POLICY.limits.per_transaction?.[BNB] ?? "0";
const daily = EXAMPLE_POLICY.limits.daily?.[BNB] ?? "0";
/** The lines that decide a payment, with the values of the real document. */
const LINES: readonly PolicyLine[] = [
  { text: "{" },
  { text: `  "actions": ${JSON.stringify(EXAMPLE_POLICY.actions)},` },
  { text: `  "confidential": ${String(EXAMPLE_POLICY.confidential)},` },
  { text: `  "assets": ${JSON.stringify(EXAMPLE_POLICY.assets)},` },
  { text: '  "limits": {' },
  { text: `    "per_transaction": "${each}",`, note: `${formatEther(BigInt(each))} BNB with fee`, rule: "each" },
  { text: `    "daily": "${daily}"`, note: `${formatEther(BigInt(daily))} BNB, six drops`, rule: "daily" },
  { text: "  }," },
  { text: `  "max_actions_per_hour": ${EXAMPLE_POLICY.max_actions_per_hour},` },
  { text: '  "destinations": {' },
  { text: `    "mode": "${EXAMPLE_POLICY.destinations.mode}",`, note: "nothing else", rule: "list" },
  { text: '    "list": [' },
  ...EXAMPLE_WALLETS.slice(0, 3).map((address, i, { length }): PolicyLine => ({
    text: `      "${address.slice(0, 6)}…${address.slice(-4)}"${i < length - 1 ? "," : ""}`,
    note: `wallet ${LETTERS[i] ?? "?"}`,
    ...(address === WALLET_B && { rule: "wallet" as const }),
  })),
  { text: "    ]" },
  { text: "  }" },
  { text: "}" },
];

interface ChoiceProps<T extends string> {
  name: string;
  legend: string;
  options: readonly (readonly [value: T, label: string])[];
  value: T;
  onChange: (value: T) => void;
}
function Choice<T extends string>({ name, legend, options, value, onChange }: ChoiceProps<T>): JSX.Element {
  return (
    <fieldset className="choice" data-choice={name}>
      <legend>{legend}</legend>
      {options.map(([option, label]) => (
        <label key={option}><input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} /><span>{label}</span></label>
      ))}
    </fieldset>
  );
}

export function Rules(): JSX.Element {
  const [amount, setAmount] = useState<(typeof AMOUNTS)[number]>("0.002");
  const [to, setTo] = useState<To>("listed");
  const [sent, setSent] = useState(0);
  const { broken, limit } = judge({ amount: parseEther(amount), to: to === "listed" ? WALLET_B : STRANGER, spentToday: MAX_SPEND * BigInt(sent) });
  const decides = ({ rule }: PolicyLine): boolean => (broken ? rule === broken : rule === "each" || rule === "daily" || rule === "wallet");
  return (
    <section className="rules light" id="rules" aria-labelledby="rules-title">
      <div className="wrap">
        <div className="head">
          <h2 id="rules-title">The keeper can only do what you signed</h2>
          <p>You sign one set of rules with a passkey. NEAR checks every payment against it, even if someone steals the program that sends it. Try to break them</p>
        </div>
        <div className="bench">
          <div className="ask">
            <h3>The keeper asks to send</h3>
            <Choice name="amount" legend="Amount" options={AMOUNTS.map((value) => [value, `${value} BNB`] as const)} value={amount} onChange={setAmount} />
            <Choice name="to" legend="To" options={TARGETS} value={to} onChange={setTo} />
            <Range label="Drops already sent today" shown={String(sent)} min={0} max={DAILY_DROPS} value={sent} onChange={setSent} />
            <div className="answer" role="status" data-ok={broken === null}>
              <Swap id={broken ?? "paid"}><strong>{broken ? "Refused by NEAR" : "Paid"}</strong><p>{limit}</p></Swap>
            </div>
          </div>
          <figure className="document">
            <figcaption>The rules your passkey signs<span>shortened</span></figcaption>
            <div className="lines" tabIndex={0} role="region" aria-label="The rules, shortened" data-ok={broken === null}>
              {LINES.map((line, i) => <div key={i} data-hit={decides(line) || undefined}><code>{line.text}</code>{line.note && <span>{line.note}</span>}</div>)}
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}
