import { Interface, id } from "ethers";
import { describe, expect, it, vi } from "vitest";
import { scanIncomingErc20Transfers } from "../src/walletfi/transactions/incoming";

const transfer = new Interface(["event Transfer(address indexed from,address indexed to,uint256 value)"]);
const network = { chainId: 1, name: "Ethereum", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://rpc.invalid"] };
const token = { chainId: 1, address: "0x00000000000000000000000000000000000000aa", symbol: "TST", name: "Test", decimals: 6, enabled: true };
const wallet = "0x00000000000000000000000000000000000000bb";
const sender = "0x00000000000000000000000000000000000000cc";

describe("incoming ERC-20 history scan", () => {
  it("records recent incoming transfers with sender, amount and confirmed status", async () => {
    const encoded = transfer.encodeEventLog(transfer.getEvent("Transfer")!, [sender, wallet, 2_500_000n]);
    const log = { address: token.address, topics: encoded.topics, data: encoded.data, blockNumber: 99, transactionHash: "0x" + "12".repeat(32), index: 3 };
    const provider = {
      getBlockNumber: vi.fn().mockResolvedValue(100),
      getLogs: vi.fn().mockResolvedValue([log]),
      getBlock: vi.fn().mockResolvedValue({ timestamp: 1_700_000_000 })
    };
    const result = await scanIncomingErc20Transfers({
      provider: provider as never, network, tokens: [token], address: wallet,
      accountIndex: 0, existing: []
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      direction: "received", assetSymbol: "TST", amount: "2.5",
      recipient: sender, status: "confirmed", blockNumber: 99,
      createdAt: 1_700_000_000_000
    });
    expect(provider.getLogs).toHaveBeenCalledWith(expect.objectContaining({
      topics: [id("Transfer(address,address,uint256)"), null, expect.any(String)]
    }));
  });

  it("does not duplicate already saved log IDs", async () => {
    const encoded = transfer.encodeEventLog(transfer.getEvent("Transfer")!, [sender, wallet, 1_000_000n]);
    const log = { address: token.address, topics: encoded.topics, data: encoded.data, blockNumber: 99, transactionHash: "0x" + "34".repeat(32), index: 1 };
    const provider = {
      getBlockNumber: vi.fn().mockResolvedValue(100),
      getLogs: vi.fn().mockResolvedValue([log]),
      getBlock: vi.fn()
    };
    const existing = [{ id: "1:" + log.transactionHash + ":1" }] as never[];
    const result = await scanIncomingErc20Transfers({
      provider: provider as never, network, tokens: [token], address: wallet,
      accountIndex: 0, existing
    });
    expect(result).toEqual([]);
    expect(provider.getBlock).not.toHaveBeenCalled();
  });
});
