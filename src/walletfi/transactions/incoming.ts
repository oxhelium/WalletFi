import { Contract, Interface, JsonRpcProvider, formatUnits, getAddress, id, zeroPadValue } from "ethers";
import type { EvmNetwork, TrackedToken } from "../types";
import type { WalletTransaction } from "../storage/vault-contract";

const transferInterface = new Interface(["event Transfer(address indexed from,address indexed to,uint256 value)"]);
const transferTopic = id("Transfer(address,address,uint256)");
const MAX_SCAN_BLOCKS = 10_000;
const CHUNK_SIZE = 2_000;

/**
 * Scans a bounded recent range of ERC-20 Transfer logs for incoming transfers.
 * Native-coin transfers are intentionally not inferred from logs.
 */
export async function scanIncomingErc20Transfers(args: {
  provider: JsonRpcProvider;
  network: EvmNetwork;
  tokens: TrackedToken[];
  address: string;
  accountIndex: number;
  existing: WalletTransaction[];
}): Promise<WalletTransaction[]> {
  const { provider, network, address, accountIndex, existing } = args;
  const recipient = getAddress(address);
  const latest = await provider.getBlockNumber();
  const fromBlock = Math.max(0, latest - MAX_SCAN_BLOCKS + 1);
  const known = new Set(existing.map(tx => tx.id));
  const found: WalletTransaction[] = [];
  const incomingTokens = args.tokens.filter(t => t.enabled && t.chainId === network.chainId);

  for (const token of incomingTokens) {
    const tokenAddress = getAddress(token.address);
    for (let start = fromBlock; start <= latest; start += CHUNK_SIZE) {
      const end = Math.min(latest, start + CHUNK_SIZE - 1);
      const logs = await provider.getLogs({
        address: tokenAddress,
        topics: [transferTopic, null, zeroPadValue(recipient, 32)],
        fromBlock: start,
        toBlock: end
      });
      for (const log of logs) {
        const idValue = network.chainId + ":" + log.transactionHash + ":" + log.index;
        if (known.has(idValue)) continue;
        const parsed = transferInterface.parseLog(log);
        if (!parsed) continue;
        const from = getAddress(String(parsed.args.from));
        if (from === recipient) continue;
        const amount = formatUnits(parsed.args.value as bigint, token.decimals);
        const block = await provider.getBlock(log.blockNumber);
        found.push({
          id: idValue,
          hash: log.transactionHash,
          chainId: network.chainId,
          accountIndex,
          direction: "received",
          assetSymbol: token.symbol,
          amount,
          recipient: from,
          createdAt: block ? Number(block.timestamp) * 1000 : Date.now(),
          status: "confirmed",
          blockNumber: log.blockNumber
        });
        known.add(idValue);
      }
    }
  }
  return found;
}

/**
 * Scans a bounded recent block window for incoming native-coin transfers.
 * Full blocks are requested only within the most recent 1,000 blocks.
 */
export async function scanIncomingNativeTransfers(args: {
  provider: JsonRpcProvider;
  network: EvmNetwork;
  address: string;
  accountIndex: number;
  existing: WalletTransaction[];
}): Promise<WalletTransaction[]> {
  const { provider, network, address, accountIndex, existing } = args;
  const recipient = getAddress(address);
  const latest = await provider.getBlockNumber();
  const fromBlock = Math.max(0, latest - 999);
  const known = new Set(existing.map(tx => tx.id));
  const found: WalletTransaction[] = [];
  for (let height = fromBlock; height <= latest; height += 1) {
    const block = await provider.getBlock(height, true);
    if (!block) continue;
    for (const tx of block.prefetchedTransactions) {
      if (!tx.to || getAddress(tx.to) !== recipient || tx.value <= 0n) continue;
      const idValue = network.chainId + ":native:" + tx.hash;
      if (known.has(idValue)) continue;
      const receipt = await provider.getTransactionReceipt(tx.hash);
      if (!receipt || receipt.status !== 1) continue;
      found.push({
        id: idValue,
        hash: tx.hash,
        chainId: network.chainId,
        accountIndex,
        direction: "received",
        assetSymbol: network.nativeCurrency.symbol,
        amount: formatUnits(tx.value, network.nativeCurrency.decimals),
        recipient: tx.from,
        createdAt: Number(block.timestamp) * 1000,
        status: "confirmed",
        blockNumber: height
      });
      known.add(idValue);
    }
  }
  return found;
}
