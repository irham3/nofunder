# Owner steps

1. Create a partner API key at https://partners.near-intents.org/ and put it in `.env`. `npm run doctor` must say "accepted".
2. `npm run dev`, open http://localhost:4173, list two brand-new wallets and a return address, sign with a passkey.
   - If the API rejects a `localhost` passkey, stop and report the exact error. The fallback (NEAR account owner) is not built.
3. Get a deposit address. Send **0.01 BNB** on BNB Chain, not less than the minimum shown.
4. Start the keeper. Wait for both drops.
5. On BscScan, open each funded wallet and check who sent the BNB. Record the hashes in the README and update the "not yet run" rows.
6. Create the GitHub repo and push, deploy `dist/` as a static site, post on X, record the video, submit (track: NEAR Intents, nomination: confidential agents).
