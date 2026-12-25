import { Contract, JsonRpcProvider, HDNodeWallet, parseUnits, isAddress } from "ethers";
import type { EvmNetwork, TrackedToken } from "../types";

const erc20TransferAbi = ["function transfer(address to, uint256 amount) returns (bool)"];

export async function sendWalletAsset(args: {
  phrase: string; accountIndex: number; network: EvmNetwork; recipient: string;
  amount: string; token?: TrackedToken;
}): Promise<string> {
  if (!isAddress(args.recipient)) throw new Error("Recipient address is invalid.");
  if (!args.amount.trim() || !Number.isFinite(Number(args.amount)) || Number(args.amount) <= 0) {
    throw new Error("Enter a valid amount greater than zero.");
  }
  const provider = new JsonRpcProvider(args.network.rpcUrls[0], args.network.chainId);
  const actual = await provider.getNetwork();
  if (Number(actual.chainId) !== args.network.chainId) throw new Error("RPC network Chain ID mismatch.");
  const wallet = HDNodeWallet.fromPhrase(args.phrase.trim().toLowerCase(), undefined, `m/44'/60'/0'/0/${args.accountIndex}`).connect(provider);
  if (args.token) {
    if (args.token.chainId !== args.network.chainId) throw new Error("Token belongs to a different network.");
    const contract = new Contract(args.token.address, erc20TransferAbi, wallet);
    const tx = await contract.transfer(args.recipient, parseUnits(args.amount, args.token.decimals));
    return tx.hash as string;
  }
  const tx = await wallet.sendTransaction({
    to: args.recipient,
    value: parseUnits(args.amount, args.network.nativeCurrency.decimals)
  });
  return tx.hash;
}
