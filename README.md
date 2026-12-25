# WalletFi

WalletFi is a self-custody, multi-account EVM wallet. This repository starts with the application foundation and wallet-domain modules.

## Principles
- Recovery phrases and private keys remain on the user's device; never send them to an API or analytics service.
- Never persist a recovery phrase or private key in plaintext.
- Support EVM networks through chain metadata and user-configurable RPC endpoints, not a hard-coded chain allowlist.
- Token visibility is per account and per network.
- WalletConnect and injected-wallet integrations are separate from WalletFi's locally managed accounts.

## Development
`npm install`
`npm run dev`

## Current foundation
- React + TypeScript + Vite
- ethers v6 for BIP-39 HD wallet derivation and EVM signing primitives
- EIP-1193 provider interface for browser wallet connections
- Modular network, token, account, and onboarding domains

## Security status
This is the initial development scaffold, not an audited production wallet. Do not use it to store funds until security review, encrypted vault implementation, transaction simulation, hardware-wallet review, and independent audit are complete.

## Open-source notices
Third-party dependencies remain separately licensed and are consumed as packages. WalletFi-owned adapters and domain modules live under `src/walletfi`. We will only copy/fork upstream source when a concrete modification requires it, and will preserve upstream license and attribution notices.
