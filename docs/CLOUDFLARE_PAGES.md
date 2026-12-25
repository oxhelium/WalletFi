# Deploy WalletFi to Cloudflare Pages

WalletFi is a Vite single-page application. Keep the GitHub repository private and connect it to Cloudflare Pages using the GitHub integration.

## Cloudflare Pages settings

- Repository: `oxhelium/WalletFi`
- Production branch: `main`
- Framework preset: `Vite` (or `None`)
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`
- Node.js: `20` or newer

The repository includes `wrangler.toml` with `pages_build_output_dir = "./dist"` for Wrangler-based deployments. No server-side environment variables are required for the static build. Users enter their own WalletConnect Project ID in WalletFi.

## Connect the private repository

1. Sign in to the Cloudflare dashboard and open **Workers & Pages**.
2. Choose **Create application** → **Pages** → **Connect to Git**.
3. Authorize Cloudflare to access the private `oxhelium/WalletFi` repository in GitHub. Grant access only to this repository if GitHub offers that choice.
4. Select `main` and apply the build settings above.
5. Start the first deployment. Cloudflare will build and publish the `dist` directory and provide a `*.pages.dev` URL.

Subsequent pushes to `main` trigger deployments automatically. Pull requests can receive preview deployments when enabled in Cloudflare Pages.

## Safe first test

- Use a fresh browser profile and a new test wallet; do not import a recovery phrase or private key that controls real funds.
- Keep recovery phrases and private keys out of GitHub, Cloudflare environment variables, logs, and support messages.
- WalletConnect requires a Project ID supplied by the user in the app. Use a development project for initial testing.
- Verify wallet creation, password lock/unlock, backup verification, account switching, QR receive, and WalletConnect approval/rejection before considering a real-wallet migration.

## Notes

Cloudflare Pages hosts the frontend only. Wallet signing and encrypted vault storage remain in the browser. RPC providers and WalletConnect relay services can still observe the network requests and metadata described in the security documentation. A successful static deployment is not a security audit.
