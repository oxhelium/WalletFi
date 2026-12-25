# WalletFi Security Notes

## Local key handling
- Recovery phrases and derived signing keys are handled in the browser.
- The encrypted vault is stored in IndexedDB.
- Vault encryption uses PBKDF2-HMAC-SHA-256 (310,000 iterations) and AES-256-GCM with a fresh random salt and IV for each encryption.
- WalletFi does not have a backend that receives recovery phrases or private keys.
- Never enter a recovery phrase into a support chat, issue, analytics form, or third-party website.

## Network and price providers
- RPC endpoints receive public blockchain queries, including the active public wallet address when balances are refreshed.
- Optional USD estimates query CoinGecko using coin IDs and token contract addresses. The wallet address and recovery phrase are not sent to CoinGecko.
- Custom RPC endpoints are user-configured and should be trusted; an RPC operator can observe queries made to it.
- Public price feeds may rate-limit, omit unlisted tokens, or return unavailable data. USD totals are estimates, not guaranteed execution prices.

## Transaction safety
- Transactions are signed locally and broadcast to the selected chain's RPC endpoint.
- Blockchain transactions are irreversible. Confirm chain, recipient, asset, amount, and gas before signing.
- Transaction history currently records sends initiated by this WalletFi installation. It is not a complete index of incoming transfers or historical wallet activity.
- A transaction hash is retained in the encrypted vault after a successful broadcast where local storage is available.

## Not audited
WalletFi is a development project and has not undergone an independent security audit. Tests and CI checks do not replace an audit. Do not store or transact significant real funds with this build.
