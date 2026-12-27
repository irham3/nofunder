![Nofunder: fund a new BNB wallet without linking it to your main one](web/public/og.png)

# Nofunder

Nofunder keeps your new BNB wallets fuelled from a confidential balance, so the chain never shows your main wallet as their first funder.

[![CI](https://github.com/irham3/nofunder/actions/workflows/ci.yml/badge.svg)](https://github.com/irham3/nofunder/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Status (27 Dec 2026).** Every release file is built, installed and started on macOS, Linux and Windows before it is published. The planner reads BNB Chain mainnet, and the checks against the live NEAR Intents API pass. The first payment with real BNB is still to come: [what is real and what is not](#what-is-real-and-what-is-not).

## Use it

**In your browser, with nothing to install:** open the [planner](https://nofunder.pages.dev/plan) and paste your new wallet addresses. It reads their balances from BNB Chain, shows which ones need gas and how much to deposit, and keeps the plan in your browser. No wallet connection, key or money needed.

**With real BNB, on your own computer:**

macOS or Linux:

```bash
curl -fsSL https://github.com/irham3/nofunder/releases/latest/download/install.sh | sh
```

Windows, in PowerShell:

```powershell
irm https://github.com/irham3/nofunder/releases/latest/download/install.ps1 | iex
```

Then type the start command it prints. Its page opens in your browser and takes you through four steps: connect a [NEAR Intents partner key](https://partners.near-intents.org/), sign the rules with a passkey, deposit about 0.01 BNB, turn the keeper on. NEAR Intents has no testnet, so this uses real funds. The [guide](https://nofunder.pages.dev/guide) covers each step, getting leftovers back and removing it.

The installer needs no root, picks the file for your system and checks it against its SHA-256 sum. The [release files](https://github.com/irham3/nofunder/releases/latest) for macOS (Apple silicon, Intel), Linux (x64, arm64) and Windows (x64) run on their own, with nothing else installed.

![The home page switching who pays the gas. My main wallet: white hoses run from your car to all three new wallets. Nofunder: your hose ends at a closed tank, and the pumps under the roof fuel the wallets](docs/screenshots/demo.gif)

The cars are wallets, the closed tank is your confidential balance and the pumps are the keeper. Orange always means gas paid by Nofunder. The amounts in the picture are an example, not a recorded run.

For judges: [requirements and rubric](docs/submission.md) and the [threat model](docs/THREAT-MODEL.md).

**Built on BNB Chain, uses NEAR Intents**

<a href="https://www.bnbchain.org"><picture><source media="(prefers-color-scheme: dark)" srcset="web/public/brand/partners/bnb-chain-logo.svg"><img src="web/public/brand/partners/bnb-chain-logo-black.svg" alt="BNB Chain" height="30"></picture></a> &nbsp;&nbsp;&nbsp; <a href="https://near-intents.org"><img src="web/public/brand/partners/near-intents-icon.png" alt="" height="30"></a> <a href="https://near-intents.org"><b>NEAR Intents</b></a>

## The problem

You open a second wallet for savings, work or a new app. A new wallet on BNB Chain needs gas, and the usual way to get it is to send some BNB from your main wallet. That transfer is public and permanent. Explorers and analytics tools use the first funder to group addresses together.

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

### Other ways to get gas into a new wallet

| Way | What the chain shows | Why it may not fit |
| --- | --- | --- |
| Send from your main wallet | Your wallet as the first funder | This is the leak |
| Withdraw from an exchange | The exchange as the first funder | A good one-time answer if you have an account. The exchange knows who you are, and you repeat it by hand each time a wallet runs low |
| [Sponsored gas](https://docs.bnbchain.org/bnb-smart-chain/developers/paymaster/overview/) | No funding transfer | A sponsor decides which users and transactions it pays for. The wallet still holds no BNB for anything else |
| Public swap to the new wallet | A payment from the route | The deposit and the recipient sit in one quote |
| Nofunder | A payment from the route | NEAR sees both sides, and the size and timing stay public |

What Nofunder adds is the part after the first payment: an agent that keeps the wallets fuelled, from a confidential balance, inside rules it cannot change.

## What is real and what is not

| Part | State |
| --- | --- |
| Policy, planner, keeper, retry and refusal handling | Real code, unit tested with a stand-in for the API |
| Local server guards (Host, Origin, grant token never served) | Tested against the real server |
| Network status, token list, public dry quote | Checked against the live APIs (`npm run doctor`) |
| Agent creation with a passkey, deposit, confidential withdrawal | Written to the SDK types, **not yet run** |
| Who pays the drops, and how many other people that address pays | **Not yet verified on chain**. See [the crowd](docs/THREAT-MODEL.md#the-crowd-is-unmeasured) |
| The planner on the public site | Balances read live from BNB Chain. The payment times are a simulation with the real planner code |
| The keeper screen on the public site | Demo money, labelled as such, with the real planner code |
| Public website | Static. The keeper runs on your machine |

## Addresses and transactions

None yet. After the first real run, `npm run proof` prints this table from the keeper's log: each drop's transaction, who signed it and where it was sent.

## Limits

- Your deposit and each drop are public transactions on BNB Chain. Amounts and timing can still be correlated, more easily when few people use the route.
- NEAR, which operates the confidential layer, can see both sides and may disclose them ([Terms, 7.1](https://docs.near-intents.org/security-compliance/terms-of-service)).
- A wallet you already funded stays linked.
- The Agent API is an experimental, mainnet-only beta. Deposit only what you can lose.
- The keeper's grant token is stored in `~/.nofunder/state.json` and your partner key next to it (both file mode 600; on Windows they rely on the protection of your user folder). Anyone with the token can trigger drops to your listed wallets, within your rules.
- If a payment's answer is lost, the keeper asks NEAR about the same request until it knows. It never sends a second one for it, and the page says so.
- One operator per server. Do not expose it to a network.
- Do not use it to get around the rules of an airdrop or any program.

## Contributing

Needs Node 24 or later.

```bash
git clone https://github.com/irham3/nofunder && cd nofunder
npm ci
npm run dev      # the keeper at http://localhost:4173, state in ./.nofunder
```

A key in `.env` ([example](.env.example)) wins over one entered in the page.

| Command | What it does |
| --- | --- |
| `npm test`, `npm run lint`, `npm run build` | What CI runs |
| `npm run doctor` | Checks the live NEAR Intents API without moving anything |
| `npm run proof` | Reads the recorded drops back from BNB Chain |
| `npm run release` | Builds `release/` for every system and installs this one into an empty home folder to check it |

```
src/core     policy and drop planner
src/server   local server, keeper, Agent API adapter
web          public page, planner, guide and the keeper's page (React)
scripts      release files and installers
art          Blender script for the pictures of the station
test         npm test
```

## Security

See [SECURITY.md](SECURITY.md) to report a problem and [the threat model](docs/THREAT-MODEL.md) for what is and is not defended.

## License

[MIT](LICENSE) for the code. The BNB Chain and NEAR Intents logos belong to their owners, who do not endorse Nofunder ([sources](web/public/brand/partners/SOURCES.md)).
