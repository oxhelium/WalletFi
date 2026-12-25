import { describe, expect, it } from "vitest";
import { reviewDappTransaction } from "../src/walletfi/connectors/dapp-transaction-review";

const network = {
  chainId: 1,
  name: "Ethereum",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://rpc.invalid.example"]
};
const address = "0x000000000000000000000000000000000000dEaD";

describe("dApp transaction review", () => {
  it("normalizes recipient and formats native value and calldata", () => {
    const review = reviewDappTransaction({
      from: address,
      to: "0x000000000000000000000000000000000000bEEF",
      value: "0xde0b6b3a7640000",
      gas: "0x5208",
      maxFeePerGas: "0x3b9aca00",
      data: "0xa9059cbb" + "00".repeat(32)
    }, network, address);
    expect(review.to).toBe("0x000000000000000000000000000000000000bEEF");
    expect(review.valueNative).toBe("1.0");
    expect(review.dataBytes).toBe(36);
    expect(review.functionSelector).toBe("0xa9059cbb");
    expect(review.contractCreation).toBe(false);
    expect(review.gasLimit).toBe("21000");
    expect(review.estimatedMaxFeeNative).toBe("0.000021");
  });

  it("rejects a sender that is not the active account", () => {
    expect(() => reviewDappTransaction({ from: "0x000000000000000000000000000000000000bEEF", to: address }, network, address))
      .toThrow(/sender does not match/);
  });

  it("rejects decimal and hexadecimal chain mismatches", () => {
    expect(() => reviewDappTransaction({ from: address, to: address, chainId: "0x89" }, network, address))
      .toThrow(/chain ID/);
    expect(() => reviewDappTransaction({ from: address, to: address, chainId: 137 }, network, address))
      .toThrow(/chain ID/);
  });

  it("rejects malformed calldata and negative values", () => {
    expect(() => reviewDappTransaction({ from: address, to: address, data: "0x123" }, network, address))
      .toThrow(/calldata/);
    expect(() => reviewDappTransaction({ from: address, to: address, value: "-1" }, network, address))
      .toThrow(/value/);
  });

  it("marks contract creation transactions explicitly", () => {
    const review = reviewDappTransaction({ from: address, data: "0x60006000" }, network, address);
    expect(review.contractCreation).toBe(true);
    expect(review.to).toBeNull();
    expect(review.valueNative).toBe("0.0");
  });
});
