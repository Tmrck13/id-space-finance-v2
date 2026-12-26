# Current tasks
- [x] Revise Pi account sizing and identity copy controls.
- [x] Add local internal-member QR, PNG download, camera scanner and manual fallback.
- [x] Test payload validation, copy fallback, downloads and mobile/desktop layouts with simulated identity and camera.
- [x] Replace simulated top-up with guarded Pi SDK approval/completion and verified wallet refresh.
- [x] Test approval failures, pending settlement, cancellations and manual-credit blocking; 10 unit tests and desktop/mobile blocked-connection checks passed.
- [x] Match approval to the supplied APPROVED response and allow RPC completion objects to proceed only to independent ledger verification.
- [x] Verify the supplied completion RPC using payment_id, txid, amount, wallet_id and ledger_id; remove top-up dependency on transactions.
- [ ] Connect live Mainnet: waiting for matching project connection/session. Historical txid persistence/linkage beyond the current RPC response is unconfirmed. No deployment authorized.
