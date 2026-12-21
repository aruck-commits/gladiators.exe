import { ENCRYPTED_KEY, ENCRYPTED_STORE, STATE_KEY, STATE_STORE, VAULT_KEY, VAULT_STORE, openDocumentDatabase } from "@/lib/document-service/storage";
import type { EncryptedBackupFile, EncryptedPayload, VaultMetadata } from "./types";

async function readValue<T>(storeName: string, key: string): Promise<T | null> {
  const database = await openDocumentDatabase();
  return new Promise<T | null>((resolve, reject) => {
    const transaction = database.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).get(key);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => reject(transaction.error);
  });
}

async function writeValue(storeName: string, key: string, value: unknown): Promise<void> {
  const database = await openDocumentDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).put(value, key);
    request.onerror = () => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
    transaction.oncomplete = () => resolve();
  }).finally(() => database.close());
}

async function deleteValue(storeName: string, key: string): Promise<void> {
  const database = await openDocumentDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).delete(key);
    request.onerror = () => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
    transaction.oncomplete = () => resolve();
  }).finally(() => database.close());
}

export function readVaultMetadata(): Promise<VaultMetadata | null> {
  return readValue<VaultMetadata>(VAULT_STORE, VAULT_KEY);
}

export function writeVaultMetadata(metadata: VaultMetadata): Promise<void> {
  return writeValue(VAULT_STORE, VAULT_KEY, metadata);
}

export function clearVaultMetadata(): Promise<void> {
  return deleteValue(VAULT_STORE, VAULT_KEY);
}

export function readEncryptedBackupValue(): Promise<EncryptedBackupFile | null> {
  return readValue<EncryptedBackupFile>(ENCRYPTED_STORE, ENCRYPTED_KEY);
}

export async function writeVaultAndEncryptedState(
  metadata: VaultMetadata,
  envelope: EncryptedPayload,
  clearPlaintext: boolean,
): Promise<void> {
  const database = await openDocumentDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction([VAULT_STORE, ENCRYPTED_STORE, STATE_STORE], "readwrite");
    const vaultRequest = transaction.objectStore(VAULT_STORE).put(metadata, VAULT_KEY);
    const encryptedRequest = transaction.objectStore(ENCRYPTED_STORE).put(envelope, ENCRYPTED_KEY);
    if (clearPlaintext) transaction.objectStore(STATE_STORE).delete(STATE_KEY);
    vaultRequest.onerror = () => reject(vaultRequest.error);
    encryptedRequest.onerror = () => reject(encryptedRequest.error);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
    transaction.oncomplete = () => resolve();
  }).finally(() => database.close());
}
