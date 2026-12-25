# Dependency and upstream strategy

WalletFi currently uses published, versioned packages rather than vendoring upstream repositories:
- ethers v6: Ethereum/EVM primitives, BIP-39 mnemonic handling, HD derivation, JSON-RPC provider and contract calls.
- React: UI runtime.
- Vite and TypeScript: build toolchain.
- lucide-react: UI icons.
- `@reown/walletkit` and `@walletconnect/core`: WalletConnect wallet-side dApp sessions and encrypted relay transport.
- `@walletconnect/ethereum-provider`: WalletFi acting as a dApp client to connect to external wallets.

WalletFi-owned adapters are implemented under `src/walletfi`. This gives WalletFi an independent domain API without copying upstream code or silently changing third-party behavior.

The connected GitHub integration available during this setup supports repository file writes but does not expose a repository-fork operation. No upstream repository has been falsely represented as forked. If a specific upstream component needs source-level changes, fork it through GitHub's fork flow, retain its original LICENSE and notices, and document the exact commit and modifications here before vendoring it.
