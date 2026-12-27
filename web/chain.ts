import type { Address } from "viem";

/** Public BNB Chain nodes that answer a browser. The second is asked only when the first fails. */
export const NODES = ["https://bsc-dataseed.bnbchain.org", "https://bsc-rpc.publicnode.com"] as const;
const PATIENCE_MS = 8000;

export interface WalletState {
  wei: bigint;
  /** Transactions the wallet has signed. */
  sent: number;
}
export interface Reading {
  at: number;
  block: number;
  wallets: ReadonlyMap<Address, WalletState>;
}

function numberAt(answers: unknown, id: number): bigint {
  const answer: unknown = Array.isArray(answers) ? answers.find((item: unknown) => typeof item === "object" && item !== null && "id" in item && item.id === id) : undefined;
  if (typeof answer !== "object" || answer === null || !("result" in answer) || typeof answer.result !== "string" || !/^0x[0-9a-f]+$/i.test(answer.result)) throw new Error("the node gave no number");
  return BigInt(answer.result);
}

async function ask(node: string, wallets: readonly Address[]): Promise<Reading> {
  const calls = [["eth_blockNumber", []], ...wallets.flatMap((address) => [["eth_getBalance", [address, "latest"]], ["eth_getTransactionCount", [address, "latest"]]])];
  const response = await fetch(node, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params }))),
    signal: AbortSignal.timeout(PATIENCE_MS),
  });
  if (!response.ok) throw new Error(`the node answered ${response.status}`);
  const answers: unknown = await response.json();
  return {
    at: Date.now(),
    block: Number(numberAt(answers, 0)),
    wallets: new Map(wallets.map((address, i) => [address, { wei: numberAt(answers, 1 + i * 2), sent: Number(numberAt(answers, 2 + i * 2)) }])),
  };
}

/** Reads every wallet in one request, so the balances belong to the same moment. */
export async function readWallets(wallets: readonly Address[]): Promise<Reading> {
  for (const node of NODES) {
    try {
      return await ask(node, wallets);
    } catch (error) {
      // The next node may still answer.
      console.warn(`${node}:`, error);
    }
  }
  throw new Error("No BNB Chain node answered. Check your connection, then try again");
}
