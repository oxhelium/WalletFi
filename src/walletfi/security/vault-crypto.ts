import type { EncryptedVaultRecord, VaultPayload } from "../storage/vault-contract";

const ITERATIONS = 310_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}
function validateNewPassword(password: string): void {
  if (password.trim().split(/\\s+/).filter(Boolean).length < 6) throw new Error("Use a wallet password containing at least 6 words.");
}
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  if (!password) throw new Error("Wallet password is required.");
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptVault(payload: VaultPayload, password: string, options: { allowLegacyPassword?: boolean } = {}): Promise<EncryptedVaultRecord> {
  if (!options.allowLegacyPassword) validateNewPassword(password);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(JSON.stringify(payload))
  );
  return {
    version: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
    kdf: "PBKDF2-SHA256",
    iterations: ITERATIONS
  };
}

/** Decryption deliberately accepts older WalletFi passwords for backward compatibility. */
export async function decryptVault(record: EncryptedVaultRecord, password: string): Promise<VaultPayload> {
  if (record.version !== 1 || record.kdf !== "PBKDF2-SHA256" || record.iterations !== ITERATIONS) {
    throw new Error("Unsupported or invalid vault format");
  }
  const key = await deriveKey(password, fromBase64(record.salt));
  try {
    const clear = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(record.iv) },
      key,
      fromBase64(record.ciphertext)
    );
    const parsed = JSON.parse(decoder.decode(clear)) as VaultPayload;
    if (typeof parsed.recoveryPhrase !== "string" || !Array.isArray(parsed.accounts)) {
      throw new Error("Vault payload is invalid");
    }
    return parsed;
  } catch {
    throw new Error("Incorrect password or corrupted wallet vault");
  }
}
