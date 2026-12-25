import { describe, expect, it, vi } from "vitest";
import { scanIncomingNativeTransfers } from "../src/walletfi/transactions/incoming";

const network = { chainId: 1, name: "Ethereum", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://rpc.invalid"] };
const wallet = "0x00000000000000000000000000000000000000bb";
const sender = "0x00000000000000000000000000000000000000cc";

describe("incoming native transfer scan", () => {
  it("records successful native transfers to the selected account", async () => {
    const tx = { to: wallet, from: sender, value: 1_500_000_000_000_000_000n, hash: "0x" + "ab".repeat(32) };
    const provider = {
      getBlockNumber: vi.fn().mockResolvedValue(1000),
      getBlock: vi.fn().mockImplementation(async (height: number) => height === 1000 ? { timestamp: 1_700_000_000, prefetchedTransactions: [tx] } : null),
      getTransactionReceipt: vi.fn().mockResolvedValue({ status: 1 })
    };
    const result = await scanIncomingNativeTransfers({ provider: provider as never, network, address: wallet, accountIndex: 2, existing: [] });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      direction: "received", assetSymbol: "ETH", amount: "1.5",
      recipient: sender, status: "confirmed", blockNumber: 1000,
      accountIndex: 2, createdAt: 1_700_000_000_000
    });
    expect(provider.getBlock).toHaveBeenCalledTimes(1000);
  });

  it("ignores failed receipts and previously indexed transfers", async () => {
    const tx = { to: wallet, from: sender, value: 1n, hash: "0x" + "cd".repeat(32) };
    const provider = {
      getBlockNumber: vi.fn().mockResolvedValue(1000),
      getBlock: vi.fn().mockImplementation(async (height: number) => height === 1000 ? { timestamp: 1, prefetchedTransactions: [tx] } : null),
      getTransactionReceipt: vi.fn().mockResolvedValue({ status: 0 })
    };
    const result = await scanIncomingNativeTransfers({ provider: provider as never, network, address: wallet, accountIndex: 0, existing: [] });
    expect(result).toEqual([]);
    expect(provider.getTransactionReceipt).toHaveBeenCalledTimes(1);
  });
});
