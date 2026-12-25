import { describe, expect, it } from "vitest";
import { sendWalletAsset } from "../src/walletfi/transactions/send";

const network = {
  chainId: 1,
  name: "Ethereum",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://rpc.invalid.example"]
};

describe("transaction input validation", () => {
  it("rejects an invalid recipient before making an RPC request", async () => {
    await expect(sendWalletAsset({
      phrase: "not used for invalid input",
      accountIndex: 0,
      network,
      recipient: "not-an-address",
      amount: "1"
    })).rejects.toThrow(/Recipient address is invalid/);
  });

  it("rejects zero, negative, empty and non-numeric amounts before RPC", async () => {
    for (const amount of ["0", "-1", "", "abc", "Infinity"]) {
      await expect(sendWalletAsset({
        phrase: "not used for invalid input",
        accountIndex: 0,
        network,
        recipient: "0x000000000000000000000000000000000000dEaD",
        amount
      })).rejects.toThrow(/valid amount greater than zero/);
    }
  });
});
