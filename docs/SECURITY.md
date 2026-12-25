# Security model

- The 12-word phrase is generated from 128 bits of browser cryptographic entropy.
- HD accounts use the standard Ethereum BIP-44 path.
- Vault encryption uses Web Crypto PBKDF2-SHA256 and AES-256-GCM with a fresh salt and IV.
- The encrypted record is suitable for IndexedDB; the phrase is never stored in plaintext by the vault store.
- WalletConnect is an external dApp connection transport; it is not the same as importing a locally controlled seed.
- The UI must require re-authentication before revealing a stored phrase and should clear revealed words from component state when the reveal view closes.

This is an implementation baseline, not an audit. Production release still requires review of threat models, browser extension injection, XSS/CSP, dependency integrity, transaction signing, clipboard handling, recovery UX, and independent audit.
