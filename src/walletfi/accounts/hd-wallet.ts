import { HDNodeWallet, Mnemonic } from "ethers";
import type { WalletAccount } from "../types";

export function createRecoveryPhrase(): string {
  return Mnemonic.fromEntropy(crypto.getRandomValues(new Uint8Array(16))).phrase;
}

export function validateRecoveryPhrase(phrase: string): boolean {
  try { return Mnemonic.isValidMnemonic(phrase.trim().toLowerCase()); } catch { return false; }
}

export function deriveAccount(phrase: string, index = 0): WalletAccount {
  if (!validateRecoveryPhrase(phrase)) throw new Error("Invalid 12-word recovery phrase");
  if (!Number.isInteger(index) || index < 0) throw new Error("Invalid account index");
  const path = `m/44'/60'/0'/0/${index}`;
  const wallet = HDNodeWallet.fromPhrase(phrase.trim().toLowerCase(), undefined, path);
  return {
    id: `hd-${index}`,
    index,
    address: wallet.address,
    label: `Account ${index + 1}`,
    source: "hd"
  };
}

export function getBackupChallenge(phrase: string, positions?: number[]): { positions: number[]; words: string[] } {
  const words = phrase.trim().split(/\s+/);
  if (words.length !== 12 || !validateRecoveryPhrase(phrase)) throw new Error("Invalid recovery phrase");
  const selected = positions ?? [...Array(12).keys()].sort(() => Math.random() - 0.5).slice(0, 4).sort((a,b) => a-b);
  if (selected.length !== 4 || new Set(selected).size !== 4 || selected.some((p) => p < 0 || p > 11)) {
    throw new Error("Challenge must contain four unique word positions");
  }
  return { positions: selected, words: selected.map((p) => words[p]) };
}

export function verifyBackupChallenge(phrase: string, positions: number[], answers: string[]): boolean {
  const words = phrase.trim().toLowerCase().split(/\s+/);
  return words.length === 12 && positions.length === 4 && answers.length === 4 &&
    positions.every((position, i) => words[position] === answers[i]?.trim().toLowerCase());
}
