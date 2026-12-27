import { join } from "node:path";
import { createPublicClient, http, isHash } from "viem";
import { bsc } from "viem/chains";
import { fileStore } from "./store.ts";

// Read-only. Prints who sent each recorded drop, as a Markdown table for the README.
// Pass transaction hashes to check those instead of the recorded drops.
const client = createPublicClient({
  chain: bsc,
  transport: http(process.env.BSC_RPC_URL ?? "https://bsc-dataseed.bnbchain.org"),
});

const given = process.argv.slice(2);
const recorded = fileStore(join(process.env.NOFUNDER_HOME ?? ".nofunder", "state.json")).read().drops;
const hashes = given.length > 0 ? given : recorded.flatMap((drop) => drop.txHash ?? []);

if (hashes.length === 0) {
  console.log("No drop with a transaction hash yet.");
} else {
  console.log("| Transaction | Signed by | Sent to | Signer's transaction count |\n| --- | --- | --- | --- |");
}
for (const hash of hashes) {
  if (!isHash(hash)) {
    console.error(`Not a transaction hash: ${hash}`);
    process.exit(2);
  }
  const { from, to } = await client.getTransaction({ hash });
  const count = await client.getTransactionCount({ address: from });
  console.log(`| https://bscscan.com/tx/${hash} | ${from} | ${to ?? "contract creation"} | ${count} |`);
}
