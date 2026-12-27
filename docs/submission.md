# Requirements and rubric

<a href="https://www.bnbchain.org"><picture><source media="(prefers-color-scheme: dark)" srcset="../web/public/brand/partners/bnb-chain-logo.svg"><img src="../web/public/brand/partners/bnb-chain-logo-black.svg" alt="BNB Chain" height="30"></picture></a> &nbsp;&nbsp;&nbsp; <a href="https://near-intents.org"><img src="../web/public/brand/partners/near-intents-icon.png" alt="" height="30"></a> <a href="https://near-intents.org"><b>NEAR Intents</b></a>

Track: BNB Privacy Hackathon, NEAR Intents. Nomination: confidential agents. Rubric lines are quoted from the [hackathon page](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon).

| Line | Where it is met | State |
| --- | --- | --- |
| "Use confidential intents in a core user flow and demonstrate the value that confidentiality provides." | `src/server/agent-api.ts` (confidential withdrawal); the first screen of the site | Code written, **not yet run with funds** |
| Originality: "Use confidential intents in a distinctly new way and explain what the design adds." | An agent that refuels wallets on its own, from a confidential balance, under rules signed once. [README, Why confidential intents](../README.md#why-confidential-intents) and [the alternatives](../README.md#other-ways-to-get-gas-into-a-new-wallet) | Met in writing. The benefit is not yet measured on chain |
| Real-world applicability: "Identify the target user and show how confidentiality solves a real problem." | [README, The problem](../README.md#the-problem) and [What an observer sees](../README.md#what-an-observer-sees) | Met in writing. No outside users yet |
| Production readiness: "Show a working flow and explain what is ready to use today." | [README, What is real](../README.md#what-is-real-and-what-is-not); the [planner](https://nofunder.pages.dev/plan) on live balances and the refusal demo | **Not met** until a real deposit and drops have run |
| Codebase | https://github.com/irham3/nofunder | Met |
| App site | https://nofunder.pages.dev/ | Met. The keeper itself installs with one line on macOS, Linux and Windows and runs locally |
| X post | None yet | **Not met** |
| Video pitch | Recorded, not uploaded yet | **Not met** |
| On-chain proof | None yet. `npm run proof` will print the table | **Not met** |
| Threat model and misuse | [docs/THREAT-MODEL.md](THREAT-MODEL.md) | Met in writing |

## The idea in four answers

- **Who, and why now:** someone on BNB Chain who opens a second wallet for savings, work or a new app, and has to put gas in it before it can do anything.
- **Why privacy is essential:** the gas transfer is the leak. Without a confidential balance the product has nothing to offer over a normal send.
- **Why BNB Chain and NEAR Intents:** the drops are BNB sent to BNB Chain wallets. The confidential balance, the signed policy and the withdrawals are all NEAR Intents Agent API features, and the keeper cannot work without them.
- **What is new:** the agent keeps working after setup. It watches wallets and refuels them within signed rules, where a private transfer tool stops after one payment.

## What is ready to use today

Checked on 27 Dec 2026:

| Part | How it was checked |
| --- | --- |
| The planner | Balances of any BNB Chain address read live from a public node, then the real planner code on a simulated clock |
| The refusals on the public page | Real policy code |
| The keeper app demo on the public page | Real planner, demo balance. It says so on the page |
| Local server, keeper, retries and refusals | `npm test`, 22 tests, with a stand-in for the API |
| One-line install | The [release workflow](../.github/workflows/release.yml) builds a file per system, then on macOS (Apple silicon, Intel), Linux (x64, arm64) and Windows (x64) refuses a changed archive, installs into an empty home folder and starts the keeper |
| Partner key check | The live API refused a made-up key and nothing was saved. Not tried with a real key |
| Reading a payment back from BNB Chain | `npm run proof` on an unrelated public transaction |
| Agent creation, deposit, confidential withdrawal | Not run. They need a partner API key, a passkey and about 0.01 BNB. NEAR Intents has no testnet |
