import { Contract, JsonRpcProvider, isAddress } from "ethers";
import type { EvmNetwork, TrackedToken } from "../types";

const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)"
] as const;

export async function inspectErc20Token(network: EvmNetwork, address: string): Promise<Omit<TrackedToken, "enabled">> {
  if (!isAddress(address)) throw new Error("Invalid token contract address");
  const provider = new JsonRpcProvider(network.rpcUrls[0], network.chainId);
  const contract = new Contract(address, ERC20_ABI, provider);
  const [name, symbol, decimals] = await Promise.all([
    contract.name() as Promise<string>,
    contract.symbol() as Promise<string>,
    contract.decimals() as Promise<bigint>
  ]);
  const precision = Number(decimals);
  if (!name.trim() || !symbol.trim() || !Number.isInteger(precision) || precision < 0 || precision > 255) {
    throw new Error("Contract returned invalid ERC-20 metadata");
  }
  return { chainId: network.chainId, address, name, symbol, decimals: precision };
}
