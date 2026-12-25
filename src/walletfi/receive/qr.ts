import { getAddress, isAddress } from "ethers";

/** Build a network-specific EVM receive URI (EIP-681 address form). */
export function buildReceiveUri(address: string, chainId: number): string {
  if (!isAddress(address)) throw new Error("A valid EVM address is required.");
  if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error("A valid EVM chain ID is required.");
  return `ethereum:${getAddress(address)}@${chainId}`;
}
