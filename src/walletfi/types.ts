export interface EvmNetwork {
  chainId: number;
  name: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
  rpcUrls: string[];
  blockExplorerUrls?: string[];
  isTestnet?: boolean;
}

export interface TrackedToken {
  chainId: number;
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logoUrl?: string;
  enabled: boolean;
}

export interface WalletAccount {
  id: string;
  index: number;
  address: string;
  label: string;
  source: "hd" | "imported" | "connected";
}

export interface AccountTokenPreference {
  accountAddress: string;
  chainId: number;
  tokenAddress: string;
  enabled: boolean;
}

export interface WalletConnectSession {
  topic: string;
  peerName?: string;
  accounts: string[];
  chains: string[];
}
