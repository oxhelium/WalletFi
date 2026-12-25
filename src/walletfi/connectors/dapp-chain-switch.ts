import type { EvmNetwork } from "../types";

export function getApprovedSwitchChain(
  requestedChainId: unknown,
  networks: EvmNetwork[],
  approvedAccounts: string[]
): { chainId: number; caipChainId: string } {
  let chainId: number;
  try {
    chainId = typeof requestedChainId === "string" && /^0x[0-9a-f]+$/i.test(requestedChainId)
      ? Number(BigInt(requestedChainId))
      : Number(requestedChainId);
  } catch {
    throw new Error("Requested chain ID is invalid.");
  }
  if (!Number.isSafeInteger(chainId) || chainId <= 0) throw new Error("Requested chain ID is invalid.");
  if (!networks.some(network => network.chainId === chainId)) {
    throw new Error("Requested chain is not configured in WalletFi.");
  }
  const caipChainId = "eip155:" + chainId;
  const approved = approvedAccounts.some(account => account.toLowerCase().startsWith(caipChainId.toLowerCase() + ":"));
  if (!approved) throw new Error("This dApp session has not been approved for the requested chain. Disconnect and reconnect with that chain selected.");
  return { chainId, caipChainId };
}
