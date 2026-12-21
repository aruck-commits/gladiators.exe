import { SHARE_KEY_STORE, openDocumentDatabase } from "@/lib/document-service/storage";
import { decryptJson, encodeBase64Url, encryptJson, importWorkingDataKey, decodeBase64Url } from "@/lib/vault/crypto";
import { vaultRuntime } from "@/lib/vault";

interface StoredShareKey {
  shareId: string;
  encryptedKey: Awaited<ReturnType<typeof encryptJson>>;
}

async function write(value: StoredShareKey): Promise<void> {
  const database = await openDocumentDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(SHARE_KEY_STORE, "readwrite");
    const request = transaction.objectStore(SHARE_KEY_STORE).put(value, value.shareId);
    request.onerror = () => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
    transaction.oncomplete = () => resolve();
  }).finally(() => database.close());
}

async function read(shareId: string): Promise<StoredShareKey | null> {
  const database = await openDocumentDatabase();
  return new Promise<StoredShareKey | null>((resolve, reject) => {
    const transaction = database.transaction(SHARE_KEY_STORE, "readonly");
    const request = transaction.objectStore(SHARE_KEY_STORE).get(shareId);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve((request.result as StoredShareKey | undefined) ?? null);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function storeOwnerShareKey(shareId: string, rawKey: Uint8Array): Promise<void> {
  const vaultKey = vaultRuntime.getActiveKey();
  await write({ shareId, encryptedKey: await encryptJson(vaultKey, { rawKey: encodeBase64Url(rawKey) }, `dpriv:share:${shareId}:owner-key:1`) });
}

export async function loadOwnerShareKey(shareId: string): Promise<CryptoKey | null> {
  const stored = await read(shareId);
  if (!stored) return null;
  const value = await decryptJson<{ rawKey: string }>(vaultRuntime.getActiveKey(), stored.encryptedKey);
  return importWorkingDataKey(decodeBase64Url(value.rawKey));
}

/** Raw share-key bytes for rebuilding a secret link. Requires an unlocked vault. */
export async function loadOwnerShareKeyBytes(shareId: string): Promise<Uint8Array | null> {
  const stored = await read(shareId);
  if (!stored) return null;
  const value = await decryptJson<{ rawKey: string }>(vaultRuntime.getActiveKey(), stored.encryptedKey);
  return decodeBase64Url(value.rawKey);
}
