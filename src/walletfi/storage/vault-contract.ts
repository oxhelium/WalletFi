/** Encrypted vault interface. Plaintext secrets never leave the browser. */
export interface EncryptedVaultRecord { version: 1; salt: string; iv: string; ciphertext: string; kdf: "PBKDF2-SHA256"; iterations: number; }
export interface VaultStore { read(): Promise<EncryptedVaultRecord | null>; write(record: EncryptedVaultRecord): Promise<void>; clear(): Promise<void>; }
export interface VaultPayload {
  recoveryPhrase: string;
  /** Optional legacy TON-native phrase retained for access to accounts created by older WalletFi builds. */
  tonMnemonic?: string;
  accounts: Array<{ index: number; label: string }>;
  networks?: import("../types").EvmNetwork[];
  tokens?: import("../types").TrackedToken[];
  transactions?: WalletTransaction[];
}

export interface WalletTransaction {
  id: string;
  hash: string;
  chainId: number;
  accountIndex: number;
  direction: "sent" | "received";
  assetSymbol: string;
  amount: string;
  recipient: string;
  createdAt: number;
  status: "pending" | "confirmed" | "failed";
  blockNumber?: number;
}
