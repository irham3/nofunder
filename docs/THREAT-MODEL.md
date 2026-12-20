# Threat model

## What is protected

- The link between your main wallet and your new wallets.
- The funds in the agent's confidential balance.

## Who can see what

| Party | Sees |
| --- | --- |
| Anyone reading BNB Chain | Your deposit, and each drop. No transfer joins the two |
| NEAR Intents operators | Both sides |
| Your RPC provider | Which wallet balances your machine asks about, and your IP address |

## Defences

| Threat | Defence |
| --- | --- |
| Keeper or its server is taken over | The signed policy only allows withdrawals of BNB to your listed addresses, within per-drop, hourly and daily limits |
| The API returns different rules from the ones requested | The preview is compared with what was sent before the passkey signs |
| A retry pays twice | The idempotency key is saved before sending and kept unless a refusal is final |
| A website calls the local server | Host and Origin are checked, and the server listens on 127.0.0.1 only |
| The grant token leaks through the browser | It is never sent to the page |

## Not defended

- Matching a deposit to drops by amount and time, especially when few people use the route.
- A program already running on your computer. It can forge the Origin header and call the local server, or read `.nofunder/state.json`, which holds the grant token (file mode 600).
- Another application listening on the same port on IPv6 loopback, which the browser may reach first.
- A timeout while the agent is being created can leave an agent on NEAR that the app does not track.
- Wallets you funded before.
