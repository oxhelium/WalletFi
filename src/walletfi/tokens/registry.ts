import { isAddress, getAddress } from "ethers";
import type { TrackedToken } from "../types";

const tokens = new Map<string, TrackedToken>();
const key = (chainId: number, address: string) => chainId + ":" + getAddress(address).toLowerCase();

export function addToken(input: Omit<TrackedToken, "address"> & { address: string }): TrackedToken {
  if (!Number.isSafeInteger(input.chainId) || input.chainId <= 0) throw new Error("Select a valid network");
  if (!isAddress(input.address)) throw new Error("Invalid token contract address");
  if (!input.symbol.trim() || !input.name.trim()) throw new Error("Token metadata is incomplete");
  if (!Number.isInteger(input.decimals) || input.decimals < 0 || input.decimals > 255) throw new Error("Invalid token decimals");
  const token = { ...input, address: getAddress(input.address) };
  tokens.set(key(token.chainId, token.address), token);
  return token;
}

export function setTokenEnabled(chainId: number, address: string, enabled: boolean): void {
  const id = key(chainId, address);
  const token = tokens.get(id);
  if (!token) throw new Error("Token not found on selected network");
  tokens.set(id, { ...token, enabled });
}

export function listTokens(chainId?: number, enabledOnly = false): TrackedToken[] {
  return [...tokens.values()].filter((t) =>
    (chainId === undefined || t.chainId === chainId) && (!enabledOnly || t.enabled)
  );
}
