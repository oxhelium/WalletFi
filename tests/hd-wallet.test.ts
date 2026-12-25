import { describe, expect, it } from "vitest";
import { createRecoveryPhrase, deriveAccount, getBackupChallenge, validateRecoveryPhrase, verifyBackupChallenge } from "../src/walletfi/accounts/hd-wallet";

describe("HD wallet foundation", () => {
  it("creates a valid 12-word phrase and derives a valid EVM address", () => {
    const phrase = createRecoveryPhrase();
    expect(phrase.split(" ")).toHaveLength(12);
    expect(validateRecoveryPhrase(phrase)).toBe(true);
    expect(deriveAccount(phrase).address).toMatch(/^0x[0-9a-fA-F]{40}$/);
  });

  it("derives different addresses for different account indexes", () => {
    const phrase = createRecoveryPhrase();
    expect(deriveAccount(phrase, 0).address).not.toBe(deriveAccount(phrase, 1).address);
  });

  it("checks the four selected backup words", () => {
    const phrase = createRecoveryPhrase();
    const challenge = getBackupChallenge(phrase, [0, 3, 6, 11]);
    expect(verifyBackupChallenge(phrase, challenge.positions, challenge.words)).toBe(true);
    expect(verifyBackupChallenge(phrase, challenge.positions, ["wrong", ...challenge.words.slice(1)])).toBe(false);
  });
});
