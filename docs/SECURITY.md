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
- Transaction history records WalletFi sends and scans a bounded recent window for incoming native and enabled ERC-20 transfers. It is not a complete historical index.
- A transaction hash is retained in the encrypted vault after a successful broadcast where local storage is available.

## Not audited
WalletFi is a development project and has not undergone an independent security audit. Tests and CI checks do not replace an audit. Do not store or transact significant real funds with this build.

## WalletConnect dApp provider
- WalletConnect Project ID is entered by the user and is not hardcoded.
- WalletConnect relays encrypted protocol messages. The relay does not receive the recovery phrase or private key from WalletFi.
- Session approval exposes the selected public address only on the supported chains/methods shown in the approval prompt.
- Each supported signing or transaction request requires a separate in-wallet approval. Native transaction prompts display the approved chain, sender, recipient (or contract creation), native value, calldata size/selector, gas limit, and a maximum fee estimate when the dApp supplies gas and fee fields. If fee fields are absent, the RPC/provider may estimate them during submission; the final network fee can differ.\n- Common ERC-20 transfer, approve, transferFrom, increase/decrease allowance and permit calldata are decoded locally for review. Amounts are shown as raw token base units because token decimals and token identity are not trusted from calldata. Unlimited approvals are flagged. Unknown or unsupported calldata remains raw hex and must be independently verified; decoding is not proof that a contract is safe. The decode is selector-based best effort only: the destination contract ABI and implementation are not authenticated, and a contract can assign different behavior to a colliding selector. Unsupported methods are rejected; `eth_sign` is deliberately not supported.
- Read-only JSON-RPC requests are forwarded to the selected network's configured RPC endpoint. That RPC operator can observe the public account address and query details.
- dApp metadata is untrusted input. Verify the dApp name, URL, transaction destination, value, chain and message before approval. A displayed name or URL is not proof of legitimacy.
- WalletFi's browser provider is experimental and has not been independently audited. Do not use it with significant real funds.

## dApp chain switching and signing prompts
- `wallet_switchEthereumChain` is accepted only for a chain already approved in that session and configured in WalletFi. WalletFi emits the WalletConnect `chainChanged` session event; it does not silently add or approve a new chain.
- `personal_sign` prompts show the message payload and signer. EIP-712 prompts show the structured typed data. Treat all dApp-provided message text and typed data as untrusted.
- WalletConnect pairing can use a camera QR scan initiated by the user; the camera is stopped when the scanner closes or a code is read.
- QR camera use requires browser camera permission and a secure context (HTTPS or localhost). Manual URI paste remains available.
