![Nofunder: gas for a new wallet that does not point back to you](docs/brand/banner.png)

# Nofunder

Nofunder keeps your new BNB wallets fuelled from a confidential balance, so the chain never shows your main wallet as their first funder.

[![CI](https://github.com/irham3/nofunder/actions/workflows/ci.yml/badge.svg)](https://github.com/irham3/nofunder/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Live page:** https://irham3.github.io/nofunder/ · **Demo video:** not recorded yet · [Requirements and rubric](docs/submission.md) · [Threat model](docs/THREAT-MODEL.md)

**Status (23 Dec 2026): not yet run with real funds.** The code builds, its tests pass and the read-only checks against the live API succeed. No agent has been created and no BNB has moved.

![The home page: a 3D diagram in which every rail from your wallet stops at one confidential balance before new wallets are paid](docs/screenshots/desktop.png)

## The problem

A new wallet on BNB Chain needs gas, and the usual way to get it is to send some BNB from your main wallet. That transfer is public and permanent. Explorers and analytics tools use the first funder to group addresses together.

## What an observer sees

| Public record | Sending from your wallet | Using Nofunder |
| --- | --- | --- |
| Who paid each new wallet | Your wallet | An address run by the route (which one, and how many people share it, is not yet verified on chain) |
| Your own transaction | One transfer per new wallet, to it | One deposit to the route |
| Wallets tied to you by a transfer | All of them | None |
| Amount and timing | Public | Public. Equal drops after random waits make matching harder, not impossible |
| The confidential layer (NEAR) | Not involved | Sees both sides |

## How it works

```mermaid
sequenceDiagram
  participant You
  participant Keeper as Keeper (your machine)
  participant NEAR as NEAR Intents (confidential)
  participant Wallet as New wallet (BNB Chain)
  You->>NEAR: Sign the rules once with a passkey
  You->>NEAR: Deposit BNB once
  loop when a wallet falls below 0.0005 BNB
    Keeper->>Keeper: Wait 20 to 90 minutes, at random
    Keeper->>NEAR: withdraw 0.002 BNB, confidential
    NEAR-->>Wallet: Drop arrives
  end
```

1. You list up to 5 new wallets and sign one set of rules: BNB only, only to those addresses (plus an optional return address), 0.002 BNB per drop, at most 6 drops a day.
2. You deposit BNB once. It lands in an agent's confidential balance.
3. The keeper watches the wallets and sends the same drop to any that runs low, never right after your deposit.

The passkey signature creates the agent, its rules and the keeper's permission in one step. The keeper cannot send anywhere you did not list, even if its server is compromised.

## Why confidential intents

A public BNB to BNB swap with a new wallet as the recipient also avoids a direct transfer. But one quote then holds both your deposit and the recipient. With a confidential balance there is one deposit, and separate withdrawals later, in a different size.

It uses the [NEAR Intents Agent API](https://docs.near-intents.org/integration/agent-api/overview), where the agent's account is its confidential balance. The keeper calls `withdraw` with `confidential: true` and an exact output of 0.002 BNB.

## What is real and what is not

| Part | State |
| --- | --- |
| Policy, planner, keeper, retry and refusal handling | Real code, unit tested with a stand-in for the API |
| Local server guards (Host, Origin, grant token never served) | Tested against the real server |
| Network status, token list, public dry quote | Checked against the live APIs (`npm run doctor`) |
| Agent creation with a passkey, deposit, confidential withdrawal | Written to the SDK types, **not yet run** |
| Who pays the drops, and how many other people that address pays | **Not yet verified on chain**. See [the crowd](docs/THREAT-MODEL.md#the-crowd-is-unmeasured) |
| The rehearsal on the public site | Simulated clock and balance, real policy and planner code |
| Public website | Static. The keeper runs on your machine |

## Try it without installing

Open [the rehearsal](https://irham3.github.io/nofunder/#try) and press **Plan the drops**. It runs the keeper's own policy and planner in your browser against a simulated clock. No wallet, no key, no money.

## Run it

Needs Node 24+, a partner API key from the [NEAR Intents partner portal](https://partners.near-intents.org/) and about 0.01 BNB on BNB Chain. There is no testnet for NEAR Intents, so every run uses real funds.

```bash
npm install
cp .env.example .env   # paste your API key
npm run dev            # http://localhost:4173
```

`npm run doctor` checks the live API without moving anything. `npm run proof` reads the recorded drops back from BNB Chain. `npm test`, `npm run lint` and `npm run build` are what CI runs.

## Addresses and transactions

None yet. After the first real run, `npm run proof` prints this table from the keeper's log: each drop's transaction, who signed it and where it was sent.

## Layout

```
src/core     policy and drop planner
src/server   local server, keeper, Agent API adapter
web          dashboard and public page
test         npm test
```

## Limits

- Your deposit and each drop are public transactions on BNB Chain. Amounts and timing can still be correlated, more easily when few people use the route.
- NEAR, which operates the confidential layer, can see both sides and may disclose them ([Terms, 7.1](https://docs.near-intents.org/security-compliance/terms-of-service)).
- A wallet you already funded stays linked.
- The Agent API is an experimental, mainnet-only beta. Deposit only what you can lose.
- The keeper's grant token is stored in `.nofunder/state.json` (file mode 600). Anyone with it can trigger drops to your listed wallets, within your rules.
- One operator per server. Do not expose it to a network.
- Do not use it to get around the rules of an airdrop or any program.

## Security

See [SECURITY.md](SECURITY.md) to report a problem and [the threat model](docs/THREAT-MODEL.md) for what is and is not defended.

## License

[MIT](LICENSE)
