import { describe, expect, it } from "vitest";
import { encryptVault, decryptVault } from "../src/walletfi/security/vault-crypto";
import type { VaultPayload } from "../src/walletfi/storage/vault-contract";

const sample: VaultPayload = {
  recoveryPhrase: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
  accounts: [{ index: 0, label: "Account 1" }],
  networks: [],
  tokens: [],
  transactions: []
};

describe("encrypted vault", () => {
  it("round-trips the wallet payload without exposing plaintext in the record", async () => {
    const record = await encryptVault(sample, "120066");
    expect(record.ciphertext).not.toContain(sample.recoveryPhrase);
    expect(record.kdf).toBe("PBKDF2-SHA256");
    expect(record.iterations).toBe(310_000);
    await expect(decryptVault(record, "120066")).resolves.toEqual(sample);
  });

  it("rejects a wrong password", async () => {
    const record = await encryptVault(sample, "120066");
    await expect(decryptVault(record, "120067")).rejects.toThrow(/Incorrect password/);
  });

  it("accepts exactly six numeric digits", async () => {
    await expect(encryptVault(sample, "120066")).resolves.toMatchObject({ kdf: "PBKDF2-SHA256" });
  });

  it("rejects passwords that are not exactly six numeric digits", async () => {
    await expect(encryptVault(sample, "12006")).rejects.toThrow(/exactly 6 numeric digits/);
    await expect(encryptVault(sample, "1234567")).rejects.toThrow(/exactly 6 numeric digits/);
    await expect(encryptVault(sample, "12ab66")).rejects.toThrow(/exactly 6 numeric digits/);
  });

  it("rejects a modified authentication tag or ciphertext", async () => {
    const record = await encryptVault(sample, "120066");
    const altered = { ...record, ciphertext: record.ciphertext.slice(0, -4) + "AAAA" };
    await expect(decryptVault(altered, "120066")).rejects.toThrow();
  });
});
