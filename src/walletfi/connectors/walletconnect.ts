import EthereumProvider from "@walletconnect/ethereum-provider";
import type { Eip1193Provider } from "../providers/eip1193";
export interface WalletConnectOptions { projectId: string; chains: number[]; optionalChains?: number[]; }
export async function connectWalletConnect(options: WalletConnectOptions): Promise<Eip1193Provider> {
  if (!options.projectId.trim()) throw new Error("WalletConnect project ID is required");
  if (!options.chains.length) throw new Error("At least one EVM chain is required");
  const optionalChains: [number, ...number[]] = options.optionalChains?.length
    ? [options.optionalChains[0], ...options.optionalChains.slice(1)]
    : [options.chains[0], ...options.chains.slice(1)];
  const provider = await EthereumProvider.init({
    projectId: options.projectId, chains: options.chains, optionalChains, showQrModal: true,
    methods: ["eth_sendTransaction", "personal_sign", "eth_signTypedData_v4"],
    events: ["chainChanged", "accountsChanged"],
    metadata: { name: "WalletFi", description: "WalletFi self-custody EVM wallet", url: window.location.origin, icons: [] }
  });
  await provider.connect();
  return provider as unknown as Eip1193Provider;
}