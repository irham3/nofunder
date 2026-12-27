import type { Address } from "viem";
import { DROP } from "../src/core/policy.ts";
import type { KeeperDeps, KeeperPort } from "../src/server/keeper.ts";
import type { State, Store } from "../src/server/store.ts";

export const A: Address = "0x1111111111111111111111111111111111111111";
export const B: Address = "0x2222222222222222222222222222222222222222";

export function memoryStore(initial: Partial<State>): Store {
  let saved = JSON.stringify({
    wallets: [A],
    agentId: "agent",
    grantToken: "token",
    nextAllowedAt: 0,
    drops: [],
    running: true,
    ...initial,
  });
  return {
    read: () => JSON.parse(saved) as State,
    write: (state) => {
      saved = JSON.stringify(state);
    },
  };
}

export function deps(store: Store, port: Partial<KeeperPort> = {}): KeeperDeps {
  return {
    store,
    delay: { minMinutes: 10, maxMinutes: 10 },
    now: () => 1_000_000,
    random: () => 0,
    newKey: () => "key-1",
    port: {
      availableWei: async () => DROP * 5n,
      walletWei: async () => 0n,
      find: async () => null,
      withdraw: async () => "op-1",
      status: async () => ({ status: "SUCCESS", txHash: "0xpaid" }),
      ...port,
    },
  };
}
