# Threat model

Checked against the code on 26 Dec 2026. No real funds have moved yet, so every statement about the live route comes from the NEAR Intents documentation or the SDK types, not from a run.

## What is protected

1. The link between your main wallet and your new wallets.
2. The BNB in the agent's confidential balance.
3. The list of your new wallets, which is sensitive even when no money moves.

## Who can see what

| Party | Sees |
| --- | --- |
| Anyone reading BNB Chain | Your deposit, and each drop with its amount and time. No transfer joins the two |
| NEAR Intents, which runs the confidential layer | Your deposit, your new wallets, your rules and every drop. Its [terms](https://docs.near-intents.org/security-compliance/terms-of-service) allow disclosure |
| The NEAR Intents partner portal | The account behind your API key. Every agent made with that key belongs to it |
| Your BNB Chain RPC provider | Your IP address, asking about all your listed wallets together, every 30 seconds while the keeper runs. That is enough to group them |
| BscScan | Your IP address and the wallet or transaction, if you click a link in the dashboard |
| The public website's host | That you opened the page. The addresses you paste are not sent to it |
| The public node behind the planner | Your IP address and the addresses you check, together. "Plan without checking" sends nothing |

The RPC row matters most in practice. Set `BSC_RPC_URL` to your own node, or to a provider that does not know you.

## Who might attack

| Attacker | Wants | What stops them |
| --- | --- | --- |
| Someone who takes over the keeper, or steals its grant token | Your confidential balance | The signed policy only allows BNB withdrawals to your listed addresses, up to 0.0021 BNB each, 6 an hour and 0.0126 BNB a day. They can waste route fees and choose bad timing. They cannot redirect funds |
| A changed or hostile API answer during setup | A wider policy, or another owner | The preview is compared with what was sent, and the passkey challenge with the preview, before you sign |
| A website open in the same browser | To drive the local server | Host and Origin are checked, only JSON is accepted, and the server listens on 127.0.0.1 |
| A script in the dashboard page | The grant token | The token is never sent to the page, and the content security policy runs only scripts served with the page. Inline styles are allowed, inline scripts are not |
| Someone who steals the partner key | Your NEAR Intents account | You type it into the local page once. It is checked, written to a file only your user can read, never sent back to the page and never logged. It cannot be replaced from the page, so nobody can swap it for theirs |
| Someone who changes the download | A keeper that behaves differently | The installer checks the archive against the SHA-256 sums of the same release. That catches a damaged or swapped archive, not a taken over GitHub account |
| A lost network answer | A second payment | The idempotency key is saved before sending and reused until the answer is final |

## Ways an observer could still link you

- **Timing.** The first drop waits 20 to 90 minutes after the deposit, chosen at random. That makes matching harder. It does not prevent it.
- **The drop size.** Every drop is 0.002 BNB, so your wallets look alike, and they also look like Nofunder users. While few people use it, the size groups them.
- **Getting leftovers back.** A return payment is the same size as a drop. If it goes to your main wallet, an observer sees that wallet receive one. Use an address you do not mind tying to the route.
- **What you do next.** Sending tokens between a new wallet and your main one, or using both in the same app at the same time, links them whatever paid for the gas.
- **History.** A wallet you funded directly before stays linked.

### The crowd is unmeasured

Hiding depends on how many other people the paying address serves. We do not know that number. On 23 Dec 2026 we read 8,000 recent blocks, about an hour, and the [published HOT Bridge contract](https://docs.near-intents.org/security-compliance/treasury-addresses) on BNB Chain paid out no BNB in that time. The drops may come from another address. The first real run will show which one, and this section will be updated with it.

## Not defended

- A program already running on your computer. It can forge the Origin header and call the local server, or read `~/.nofunder`, which holds the grant token, your wallet list and your partner key (file mode 600, not encrypted).
- Another application on the same port on IPv6 loopback, which the browser may reach first.
- A timeout while the agent is being created. It can leave an agent on NEAR that the app does not track. It holds no funds.
- NEAR Intents going down, freezing funds or changing the API. It is an experimental beta, and your balance sits there until it is paid out.
- The keeper's permission ends after 90 days, and the app cannot renew it. Return what is left before then.

## Misuse

Breaking a public link helps people with an ordinary reason to separate wallets. It could also help someone hide where money came from, or pretend to be several people.

| Misuse | What limits it | What does not |
| --- | --- | --- |
| Moving stolen or illicit funds | The policy caps an agent at 0.0126 BNB a day and 5 wallets. NEAR Intents sees both sides and can act on a report | The caps are in open source code. Someone can change them and use their own key |
| Many fake users for an airdrop or a vote | Five wallets per agent, one agent per keeper. The page and the README ask you not to do it | Someone can run several keepers |
| Paying gas for a phishing or scam wallet | The same caps, and the drops stay public | Nofunder does not screen addresses |

Nofunder adds no secrecy against NEAR Intents, and does not claim to. A person with a lawful request can ask it for the link, and you keep your own record of every drop in `~/.nofunder/state.json`.
