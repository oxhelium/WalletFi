# WalletFi architecture

## Domain boundaries
- `accounts`: BIP-39 phrase validation and BIP-44 Ethereum account derivation.
- `networks`: arbitrary EVM chain metadata and RPC configuration.
- `tokens`: chain-scoped token registry and per-token visibility state.
- `providers`: EIP-1193 injected-provider adapter.
- `security`: secret-handling rules and encrypted-vault boundary.
- `connectors`: external dApp-client WalletConnect and wallet-side Reown WalletKit are isolated from local HD accounts. The wallet-side provider gates session proposals and each signing/broadcast request.
- `storage`: encrypted IndexedDB vault will own persistence; no plaintext secret storage.

## Network support
EVM support is metadata-driven. A network is supported when it exposes a compatible JSON-RPC endpoint and valid chain metadata. Some chains may require custom RPC URLs, explorer URLs, native currency metadata, or chain-specific transaction handling. "All EVM networks" cannot mean every chain is preconfigured or guaranteed to work with every dApp.

## Token import
The token form must bind a contract to a selected chain ID, read ERC-20 name/symbol/decimals from that chain, validate the contract, and store visibility per account and chain. A token being registered is distinct from being enabled in the visible Assets list.

## Account lifecycle
BIP-39 128-bit entropy produces a 12-word phrase. Accounts derive using `m/44'/60'/0'/0/{index}`. A backup challenge asks for four randomly selected word positions. Skip bypasses the challenge, not the user's responsibility to secure the phrase.

## Security gates before production
1. Password-derived authenticated encryption for vault data.
2. Secure secret reveal with explicit re-authentication and auto-clear.
3. CSP, dependency review, supply-chain pinning, and no secret-bearing telemetry.
4. Transaction simulation, chain/account confirmation, phishing protections.
5. Independent security audit and recovery testing.

## Receive flow
- Receive QR codes are generated locally from an EIP-681-style `ethereum:<address>@<chainId>` URI.
- The QR encodes the selected chain ID and address only; it does not include an amount or token contract.
- Always verify the receiving network before sharing the address. A QR code does not guarantee that a sender wallet supports the selected chain.

## WalletConnect wallet-side provider
- The dApp tab uses Reown WalletKit with a Project ID supplied by the wallet owner; no project ID is hardcoded.
- Session proposals are shown for explicit approval. Only configured EVM chains and the supported method allowlist are granted.
- Signing and transaction requests are individually presented for approval. Private keys are derived locally from the unlocked recovery phrase and are never sent to the relay or a backend.
- The current provider intentionally blocks unsupported signing methods, including `eth_sign`. It supports native `eth_sendTransaction`, `personal_sign`, `eth_signTypedData_v4`, and a limited set of read-only JSON-RPC calls.
- WalletKit is initialized from the browser-persisted public Project ID and restores its persisted sessions when the dApp panel mounts again. The Project ID is not a secret; the recovery phrase/private key is never stored in this setting.
- New session approvals include the HD accounts currently present in the wallet. Active-account changes emit `accountsChanged` for each session chain, with an empty list when the newly selected account was not approved for that chain. Requests remain blocked unless the selected account and requested chain are present in the session CAIP-10 account list. HD accounts added later require a fresh dApp approval.
- This is an experimental browser wallet provider. Persistent-session restoration depends on WalletKit/browser storage, and live dApp compatibility, phishing detection, request simulation, and independent security review remain production-hardening tasks.

## dApp wallet improvements
- WalletConnect QR scanning is performed locally in the browser with `qr-scanner`; manual URI entry remains supported.
- dApps can request switching only to a chain already included in their approved EVM session. WalletFi emits a `chainChanged` event for that session.
- Signing approvals display personal-sign message text or EIP-712 structured data before the user approves.


## dApp session permissions
- Active WalletConnect sessions display their protocol expiry and the EVM CAIP-10 accounts approved for each dApp.
- Individual account permissions are revoked with WalletKit `updateSession`, preserving the remaining namespace fields. The last approved account for a chain is not removed in isolation; disconnect the complete session instead.
- Session expiry is protocol-managed. WalletFi can request the WalletConnect `extendSession` operation, but does not promise an arbitrary user-selected expiry or a local timer-based extension.
- A session update is sent to the peer and may not take effect in the dApp until it processes the update. If an account permission update fails or the peer behaves unexpectedly, disconnect the session.
