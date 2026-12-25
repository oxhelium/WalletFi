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
    const record = await encryptVault(sample, "correct horse battery staple river mountain");
    expect(record.ciphertext).not.toContain(sample.recoveryPhrase);
    expect(record.kdf).toBe("PBKDF2-SHA256");
    expect(record.iterations).toBe(310_000);
    await expect(decryptVault(record, "correct horse battery staple river mountain")).resolves.toEqual(sample);
  });

  it("rejects a wrong password", async () => {
    const record = await encryptVault(sample, "correct horse battery staple river mountain");
    await expect(decryptVault(record, "incorrect horse battery staple river mountain")).rejects.toThrow(/Incorrect password/);
  });

  it("rejects a weak password", async () => {
    await expect(encryptVault(sample, "short")).rejects.toThrow(/at least 6 words/);
  });

  it("rejects a modified authentication tag or ciphertext", async () => {
    const record = await encryptVault(sample, "correct horse battery staple river mountain");
    const altered = { ...record, ciphertext: record.ciphertext.slice(0, -4) + "AAAA" };
    await expect(decryptVault(altered, "correct horse battery staple river mountain")).rejects.toThrow();
  });
});
