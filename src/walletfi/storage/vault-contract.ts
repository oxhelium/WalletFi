/**
 * Encrypted vault interface. Implementations must only persist authenticated ciphertext.
 * Plaintext phrases/private keys may exist only in short-lived memory while unlocked.
 */
export interface EncryptedVaultRecord {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
  kdf: "PBKDF2-SHA256";
  iterations: number;
}

export interface VaultStore {
  read(): Promise<EncryptedVaultRecord | null>;
  write(record: EncryptedVaultRecord): Promise<void>;
  clear(): Promise<void>;
}

export interface VaultPayload {
  recoveryPhrase: string;
  accounts: Array<{ index: number; label: string }>;
}
