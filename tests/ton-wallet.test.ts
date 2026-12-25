import { describe, expect, it } from "vitest";
import { generateTonMnemonic, validateTonMnemonic, validateTonTransfer } from "../src/walletfi/ton/ton-wallet";

describe("TON wallet primitives", () => {
  it("generates a valid 24-word TON mnemonic", async () => {
    const phrase = (await generateTonMnemonic()).join(" ");
    expect(phrase.split(/\s+/)).toHaveLength(24);
    expect(await validateTonMnemonic(phrase)).toBe(true);
  });

  it("rejects incomplete or invalid TON mnemonics", async () => {
    expect(await validateTonMnemonic("one two three")).toBe(false);
  });

  it("accepts a positive TON amount and a basechain address", () => {
    expect(validateTonTransfer("0:" + "0".repeat(64), "0.25")).toBe(250000000n);
  });

  it("rejects invalid addresses and zero or malformed amounts", () => {
    expect(() => validateTonTransfer("not-an-address", "1")).toThrow();
    expect(() => validateTonTransfer("0:" + "0".repeat(64), "0")).toThrow();
    expect(() => validateTonTransfer("0:" + "0".repeat(64), "1.0000000001")).toThrow();
  });
});
