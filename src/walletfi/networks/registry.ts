import type { EvmNetwork } from "../types";

const networks = new Map<number, EvmNetwork>();

export function validateNetwork(input: EvmNetwork): EvmNetwork {
  if (!Number.isSafeInteger(input.chainId) || input.chainId <= 0) throw new Error("Invalid EVM chain ID");
  if (!input.name.trim()) throw new Error("Network name is required");
  if (!input.rpcUrls.length || input.rpcUrls.some((url) => !/^https?:\/\//i.test(url))) {
    throw new Error("At least one valid HTTP(S) RPC URL is required");
  }
  if (input.nativeCurrency.decimals !== 18) {
    // EVM native assets are not universally 18 decimals; accept valid explicit metadata.
    if (!Number.isInteger(input.nativeCurrency.decimals) || input.nativeCurrency.decimals < 0 || input.nativeCurrency.decimals > 255) {
      throw new Error("Invalid native currency decimals");
    }
  }
  return { ...input, rpcUrls: [...new Set(input.rpcUrls)] };
}

export function addNetwork(network: EvmNetwork): void {
  const valid = validateNetwork(network);
  networks.set(valid.chainId, valid);
}

export function removeNetwork(chainId: number): void { networks.delete(chainId); }
export function getNetwork(chainId: number): EvmNetwork | undefined { return networks.get(chainId); }
export function listNetworks(): EvmNetwork[] { return [...networks.values()]; }
export function replaceNetworks(items: EvmNetwork[]): void {
  networks.clear();
  for (const item of items) addNetwork(item);
}
