# Dependency and upstream strategy

WalletFi currently uses published, versioned packages rather than vendoring upstream repositories:
- ethers v6: Ethereum/EVM primitives, BIP-39 mnemonic handling, HD derivation, JSON-RPC provider and contract calls.
- React: UI runtime.
- Vite and TypeScript: build toolchain.
- lucide-react: UI icons.
- `@reown/walletkit` and `@walletconnect/core`: WalletConnect wallet-side dApp sessions and encrypted relay transport.
- `@walletconnect/ethereum-provider`: WalletFi acting as a dApp client to connect to external wallets.
- `qr-scanner`: browser camera QR decoding for WalletConnect pairing. Camera access is requested only when the user opens the scanner.

WalletFi-owned adapters are implemented under `src/walletfi`. This gives WalletFi an independent domain API without copying upstream code or silently changing third-party behavior.

The connected GitHub integration available during this setup supports repository file writes but does not expose a repository-fork operation. No upstream repository has been falsely represented as forked. If a specific upstream component needs source-level changes, fork it through GitHub's fork flow, retain its original LICENSE and notices, and document the exact commit and modifications here before vendoring it.

## Dependency security process
- CI runs `npm audit fix` for compatible updates, then `npm audit --audit-level=moderate`; it prints vulnerable package names, severity, dependency paths, and fix availability.\n- The root package manifest pins audited WalletConnect/Reown and Vite/Vitest releases and overrides vulnerable transitive `es-toolkit`, `semver`, and `zod` versions. These overrides are checked by the full typecheck/test/build pipeline because transitive package API compatibility must be verified.
- Do not use `npm audit fix --force` without reviewing major-version changes and running the complete test/build suite.
- This repository currently has no committed npm lockfile. Until a lockfile is added, npm may resolve different transitive versions on later installs; CI audit output must be reviewed for each dependency update.
