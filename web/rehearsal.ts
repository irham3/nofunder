import { animate, stagger } from "motion";
import type { Address } from "viem";
import { formatEther, parseEther } from "viem/utils";
import { delayMs, parseDelayRange, planDrop, type Plan } from "../src/core/planner.ts";
import { buildPolicy, DROP, MAX_SPEND, parseWallets } from "../src/core/policy.ts";

const DEPOSIT = parseEther("0.01");
const DELAYS = parseDelayRange("20-90");
const REASONS: Record<Extract<Plan, { kind: "wait" }>["reason"], string> = {
  delay: "it is still waiting",
  "daily-cap": "the daily limit is reached",
  "all-fuelled": "every wallet has gas",
  "low-balance": "the confidential balance is too low for another drop",
};

interface Drop {
  at: number;
  wallet: Address;
  left: bigint;
}

/** Plays the real planner against a simulated clock, starting from empty wallets. */
export function rehearse(wallets: Address[], random: () => number): { drops: Drop[]; stopped: string } {
  const balances = wallets.map((address) => ({ address, wei: 0n }));
  const drops: Drop[] = [];
  let available = DEPOSIT;
  // Never straight after the deposit: the first drop waits too.
  let now = delayMs(DELAYS, random);
  for (;;) {
    const plan = planDrop({ balances, now, nextAllowedAt: now, available, dropTimes: drops.map((d) => d.at), random });
    if (plan.kind === "wait") return { drops, stopped: REASONS[plan.reason] };
    for (const balance of balances) if (balance.address === plan.wallet) balance.wei = DROP;
    // The ceiling is assumed spent; the real route fee is lower.
    available -= MAX_SPEND;
    drops.push({ at: now, wallet: plan.wallet, left: available });
    now += delayMs(DELAYS, random);
  }
}

const clock = (ms: number): string => {
  const minutes = Math.round(ms / 60_000);
  return `+${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};

function row(drop: Drop, last: number): HTMLLIElement {
  const item = document.createElement("li");
  // Where this drop falls on the line from the deposit to the last drop.
  item.style.setProperty("--at", `${(drop.at / last) * 100}%`);
  const time = document.createElement("time");
  time.textContent = clock(drop.at);
  const wallet = document.createElement("code");
  wallet.textContent = drop.wallet;
  const note = document.createElement("span");
  note.textContent = `${formatEther(DROP)} BNB sent, at least ${formatEther(drop.left)} BNB left`;
  item.append(time, wallet, note);
  return item;
}

export function startRehearsal(): void {
  const form = document.querySelector<HTMLFormElement>("#rehearse");
  const status = document.querySelector("#try-status");
  const list = document.querySelector("#try-plan");
  const details = document.querySelector<HTMLDetailsElement>("#try-policy");
  const code = details?.querySelector("code");
  if (!form || !status || !list || !details || !code) throw new Error("rehearsal markup is missing");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    let wallets: Address[];
    try {
      wallets = parseWallets(String(new FormData(form).get("wallets")).split(/\s+/).filter(Boolean));
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Check the addresses.";
      list.replaceChildren();
      details.hidden = true;
      return;
    }
    const { drops, stopped } = rehearse(wallets, Math.random);
    status.textContent = `Simulated: ${drops.length} drops from a ${formatEther(DEPOSIT)} BNB deposit, then it stops because ${stopped}.`;
    const last = drops.at(-1)?.at ?? 1;
    list.replaceChildren(...drops.map((drop) => row(drop, last)));
    code.textContent = JSON.stringify(buildPolicy(wallets), null, 2);
    details.hidden = false;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animate(list.querySelectorAll("li"), { opacity: [0, 1], x: [-8, 0] }, { delay: stagger(0.12), duration: 0.3 });
    }
  });
}
