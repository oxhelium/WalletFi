import { describe, expect, it } from "vitest";
import { createRecoveryPhrase } from "../src/walletfi/accounts/hd-wallet";
import { deriveTonWallet, validateTonMnemonic, validateTonTransfer } from "../src/walletfi/ton/ton-wallet";

describe("TON multichain wallet primitives", () => {
  it("derives a TON V4R2 account from the same 12-word BIP-39 phrase used by EVM", async () => {
    const phrase = createRecoveryPhrase();
    expect(phrase.split(/\s+/)).toHaveLength(12);
    expect(await validateTonMnemonic(phrase)).toBe(true);
    const account = await deriveTonWallet(phrase);
    expect(account.address).toMatch(/^UQ/);
  });

  it("rejects incomplete or invalid recovery phrases", async () => {
    expect(await validateTonMnemonic("one two three")).toBe(false);
    await expect(deriveTonWallet("one two three")).rejects.toThrow();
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
