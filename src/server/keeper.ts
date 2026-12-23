import type { Address } from "viem";
import { delayMs, planDrop, type DelayRange, type Plan } from "../core/planner.ts";
import type { State, Store } from "./store.ts";

/** The provider said no: nothing was sent and repeating the same request will not help. */
export class Refused extends Error {}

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

async function settle(deps: KeeperDeps): Promise<TickResult> {
  const { pending, agentId, grantToken } = deps.store.read();
  if (!pending || !agentId || !grantToken) return { kind: "idle" };
  let { correlationId } = pending;
  if (!correlationId) {
    try {
      correlationId = await deps.port.withdraw({
        agentId,
        grantToken,
        wallet: pending.wallet,
        key: pending.key,
      });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      update(deps.store, (state) => delete state.pending);
      return stop(deps, error.message);
    }
    update(deps.store, (state) => {
      state.pending = { ...pending, correlationId };
    });
  }
  const { status, failureCode, txHash } = await deps.port.status(correlationId);
  if (STUCK.has(status)) return stop(deps, `withdrawal ${status}: check it before restarting`);
  if (!FINAL.has(status)) return { kind: "settling" };

  update(deps.store, (state) => {
    state.drops.push({ at: deps.now(), wallet: pending.wallet, status, correlationId, txHash: txHash ?? undefined });
    state.nextAllowedAt = deps.now() + delayMs(deps.delay, deps.random);
    delete state.pending;
  });
  if (status !== "SUCCESS") return stop(deps, `withdrawal ${status}: ${failureCode ?? "no code"}`);
  return { kind: "settling" };
}

export async function tick(deps: KeeperDeps): Promise<TickResult> {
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
  fresh.pending = { key: deps.newKey(), wallet: plan.wallet };
  deps.store.write(fresh);
  await settle(deps);
  return plan;
}
