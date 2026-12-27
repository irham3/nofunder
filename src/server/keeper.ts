import type { Address } from "viem";
import { delayMs, planDrop, type DelayRange, type Plan } from "../core/planner.ts";
import type { Creating, State, Store } from "./store.ts";

/** The provider said no to this request, and repeating it will not help. */
export class Refused extends Error {
  /** It was not about the payment itself, so an earlier try may still have been paid. */
  readonly unread: boolean;
  constructor(message: string, unread = false) {
    super(message);
    this.unread = unread;
  }
}

export interface KeeperPort {
  availableWei(agentId: string): Promise<bigint>;
  walletWei(address: Address): Promise<bigint>;
  /** Sends one drop. The same key must never pay twice. */
  withdraw(request: {
    agentId: string;
    grantToken: string;
    wallet: Address;
    key: string;
  }): Promise<string>;
  /** Looks an earlier request up by its key, for when the answer to it was lost. */
  find(agentId: string, key: string): Promise<string | null>;
  status(correlationId: string): Promise<{ status: string; failureCode?: string | null; txHash?: string | null }>;
}

export interface KeeperDeps {
  port: KeeperPort;
  store: Store;
  delay: DelayRange;
  now: () => number;
  random: () => number;
  newKey: () => string;
}

export const FINAL = new Set(["SUCCESS", "FAILED", "REFUNDED"]);
/** A signature that has not arrived by now never left this computer. */
const SIGNATURE_GRACE_MS = 120_000;
const STUCK = new Set(["UNCERTAIN", "NEEDS_REVIEW", "PENDING_APPROVAL"]);

export type TickResult = Plan | { kind: "idle" | "settling" | "stopped" };

/** Re-reads before writing: the owner may pause the keeper while a request is in flight. */
function update(store: Store, change: (state: State) => void): void {
  const state = store.read();
  change(state);
  store.write(state);
}

function stop(deps: KeeperDeps, message: string): TickResult {
  update(deps.store, (state) => {
    state.running = false;
    state.lastError = message;
  });
  return { kind: "stopped" };
}

async function watchDeposit(deps: KeeperDeps): Promise<void> {
  const { deposit } = deps.store.read();
  if (!deposit || FINAL.has(deposit.status)) return;
  const { status } = await deps.port.status(deposit.correlationId);
  if (status === deposit.status) return;
  update(deps.store, (state) => {
    // The owner may have asked for a new deposit address while the status loaded.
    if (state.deposit?.correlationId !== deposit.correlationId) return;
    state.deposit = { ...deposit, status };
    // A drop right after the deposit is the easiest pair to match, so the clock restarts here.
    if (status === "SUCCESS") state.nextAllowedAt = deps.now() + delayMs(deps.delay, deps.random);
  });
}

/** An unpaid address ends FAILED a day after it expires, so this list empties itself. */
async function watchReplacedDeposits(deps: KeeperDeps): Promise<void> {
  for (const id of deps.store.read().replacedDeposits ?? []) {
    const { status } = await deps.port.status(id);
    if (!FINAL.has(status)) continue;
    update(deps.store, (state) => {
      state.replacedDeposits = state.replacedDeposits?.filter((other) => other !== id);
      if (status === "SUCCESS") state.nextAllowedAt = deps.now() + delayMs(deps.delay, deps.random);
    });
  }
}

/** NEAR reports the outcome of an agent whose signature was already handed in. */
async function watchCreation(deps: KeeperDeps): Promise<void> {
  const { creating } = deps.store.read();
  if (!creating) return;
  const { status } = await deps.port.status(creating.correlationId);
  finishCreation(deps.store, creating, status, deps.now());
}

/** Moves a created agent into place, or clears one that can no longer be created. No money is involved yet. */
export function finishCreation(store: Store, creating: Creating, status: string, now: number): void {
  const lost = status === "PENDING_SIGNATURE" && now - creating.at > SIGNATURE_GRACE_MS;
  if (!FINAL.has(status) && !lost) return;
  update(store, (state) => {
    if (state.creating?.correlationId !== creating.correlationId) return;
    delete state.creating;
    if (status === "SUCCESS") {
      const { agentId, grantToken, wallets, returnAddress } = creating;
      Object.assign(state, { agentId, grantToken, wallets, returnAddress, lastError: undefined });
    } else {
      state.lastError = "NEAR did not create your agent. No money was involved. Sign the rules again";
    }
  });
}

/** The payment may or may not have left, and only NEAR can tell. */
export function isUnknown({ status, tried, correlationId }: NonNullable<State["pending"]>): boolean {
  return status === undefined ? tried === true && !correlationId : STUCK.has(status);
}

const UNKNOWN = "It is not known yet whether the last payment left. Nofunder keeps asking and will not send it twice, so do not pay that wallet yourself";

/** The request for a payment. Asking again with the same key never pays twice. */
async function send(deps: KeeperDeps, pending: NonNullable<State["pending"]>, agentId: string, grantToken: string): Promise<string | TickResult> {
  update(deps.store, (state) => {
    state.pending = { ...pending, tried: true };
  });
  try {
    return await deps.port.withdraw({ agentId, grantToken, wallet: pending.wallet, key: pending.key });
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    if (error.unread && pending.tried !== false) return (await deps.port.find(agentId, pending.key)) ?? stop(deps, UNKNOWN);
    update(deps.store, (state) => delete state.pending);
    return stop(deps, error.message);
  }
}

async function settle(deps: KeeperDeps): Promise<TickResult> {
  const { pending, agentId, grantToken } = deps.store.read();
  if (!pending || !agentId || !grantToken) return { kind: "idle" };
  let { correlationId } = pending;
  if (!correlationId) {
    const sent = await send(deps, pending, agentId, grantToken);
    if (typeof sent !== "string") return sent;
    correlationId = sent;
    update(deps.store, (state) => {
      state.pending = { ...pending, tried: true, correlationId };
    });
  }
  const { status, failureCode, txHash } = await deps.port.status(correlationId);
  if (!FINAL.has(status)) {
    update(deps.store, (state) => {
      if (state.pending) state.pending.status = status;
    });
    return STUCK.has(status) ? stop(deps, UNKNOWN) : { kind: "settling" };
  }

  update(deps.store, (state) => {
    state.drops.push({ at: deps.now(), wallet: pending.wallet, status, correlationId, txHash: txHash ?? undefined });
    state.nextAllowedAt = deps.now() + delayMs(deps.delay, deps.random);
    delete state.pending;
    if (status === "SUCCESS" && state.lastError === UNKNOWN) state.lastError = undefined;
  });
  if (status !== "SUCCESS") return stop(deps, `The last payment did not go through (${failureCode ?? status.toLowerCase()}). Look at the wallet's balance, then turn the keeper on again. It only pays a wallet that is still empty`);
  return { kind: "settling" };
}

export async function tick(deps: KeeperDeps): Promise<TickResult> {
  await watchCreation(deps);
  if (!deps.store.read().grantToken) return { kind: "idle" };
  await watchDeposit(deps);
  await watchReplacedDeposits(deps);
  const state = deps.store.read();
  const { agentId } = state;
  if (!agentId) return { kind: "idle" };
  // An in-flight withdrawal is followed even when the keeper is paused.
  if (state.pending) return settle(deps);
  if (!state.running) return { kind: "idle" };

  const balances = await Promise.all(
    state.wallets.map(async (address) => ({ address, wei: await deps.port.walletWei(address) })),
  );
  const plan = planDrop({
    balances,
    now: deps.now(),
    nextAllowedAt: state.nextAllowedAt,
    available: await deps.port.availableWei(agentId),
    dropTimes: state.drops.map((drop) => drop.at),
    random: deps.random,
  });
  if (plan.kind === "wait") return plan;

  // Re-read: the owner may have paused or queued a return while the balances loaded.
  const fresh = deps.store.read();
  if (!fresh.running || fresh.pending) return { kind: "idle" };
  fresh.pending = { key: deps.newKey(), wallet: plan.wallet, tried: false };
  deps.store.write(fresh);
  await settle(deps);
  return plan;
}
