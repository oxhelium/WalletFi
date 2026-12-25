import type { EncryptedVaultRecord, VaultStore } from "./vault-contract";

const DB_NAME = "walletfi-local";
const STORE_NAME = "vault";
const RECORD_KEY = "primary";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local vault database"));
  });
}

export class IndexedDbVaultStore implements VaultStore {
  async read(): Promise<EncryptedVaultRecord | null> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(RECORD_KEY);
      request.onsuccess = () => resolve((request.result as EncryptedVaultRecord | undefined) ?? null);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { resolve((request.result as EncryptedVaultRecord | undefined) ?? null); db.close(); };
    });
  }

  async write(record: EncryptedVaultRecord): Promise<void> {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record, RECORD_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async clear(): Promise<void> {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }
}
