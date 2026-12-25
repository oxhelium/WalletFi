import { getAddress, isAddress } from "ethers";

export interface AccountChangedEvent {
  topic: string;
  chainId: number;
  caipChainId: string;
  accounts: string[];
}

/** Build EIP-1193 accountsChanged payloads only for chains represented in a WalletConnect session. */
export function buildAccountChangedEvents(sessions: any[], activeAddress: string): AccountChangedEvent[] {
  if (!isAddress(activeAddress)) throw new Error("Active account address is invalid.");
  const normalized = getAddress(activeAddress);
  const events: AccountChangedEvent[] = [];
  for (const session of sessions) {
    const topic = typeof session?.topic === "string" ? session.topic : "";
    const approved = session?.namespaces?.eip155?.accounts;
    if (!topic || !Array.isArray(approved)) continue;
    const chainIds = [...new Set(approved.map((entry: unknown) => {
      if (typeof entry !== "string") return null;
      const parts = entry.split(":");
      if (parts.length !== 3 || parts[0] !== "eip155" || !/^\d+$/.test(parts[1]) || !isAddress(parts[2])) return null;
      return Number(parts[1]);
    }).filter((value: number | null): value is number => value !== null && Number.isSafeInteger(value) && value > 0))];
    for (const chainId of chainIds) {
      const isApproved = approved.some((entry: unknown) => {
        if (typeof entry !== "string") return false;
        const parts = entry.split(":");
        return parts.length === 3 && parts[0] === "eip155" && Number(parts[1]) === chainId &&
          isAddress(parts[2]) && getAddress(parts[2]) === normalized;
      });
      events.push({ topic, chainId, caipChainId: "eip155:" + chainId, accounts: isApproved ? [normalized] : [] });
    }
  }
  return events;
}
