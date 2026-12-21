import { DocumentServiceError } from "@/lib/document-service";
import type { DocumentStorage, MutableDocumentStorageState } from "@/lib/document-service";
import { ENCRYPTED_KEY, ENCRYPTED_STORE, openDocumentDatabase } from "@/lib/document-service/storage";
import { decryptJson, encryptJson } from "./crypto";
import type { EncryptedPayload, VaultStatePayload } from "./types";

export interface EncryptedDocumentStorage extends DocumentStorage {
  readState(): Promise<MutableDocumentStorageState>;
  replaceState(state: MutableDocumentStorageState): Promise<void>;
  hasStateEnvelope(): Promise<boolean>;
}

function emptyState(): MutableDocumentStorageState {
  return { documents: new Map(), folders: new Map(), versions: new Map() };
}

export function stateToPayload(state: MutableDocumentStorageState): VaultStatePayload {
  return {
    documents: [...state.documents.values()],
    folders: [...state.folders.values()],
    versions: [...state.versions.values()],
  };
}

export function payloadToState(value: unknown): MutableDocumentStorageState {
  if (!value || typeof value !== "object") throw new DocumentServiceError("VAULT_ERROR", "The encrypted document archive is malformed.");
  const payload = value as Partial<VaultStatePayload>;
  if (!Array.isArray(payload.documents) || !Array.isArray(payload.folders) || !Array.isArray(payload.versions)) {
    throw new DocumentServiceError("VAULT_ERROR", "The encrypted document archive is malformed.");
  }
  const state = emptyState();
  for (const document of payload.documents) {
    if (!document || typeof document.id !== "string" || state.documents.has(document.id)) throw new DocumentServiceError("VAULT_ERROR", "The encrypted document archive contains invalid records.");
    state.documents.set(document.id, { ...document });
  }
  for (const folder of payload.folders) {
    if (!folder || typeof folder.id !== "string" || state.folders.has(folder.id)) throw new DocumentServiceError("VAULT_ERROR", "The encrypted folder archive contains invalid records.");
    state.folders.set(folder.id, { ...folder });
  }
  for (const version of payload.versions) {
    if (!version || typeof version.id !== "string" || state.versions.has(version.id)) throw new DocumentServiceError("VAULT_ERROR", "The encrypted version archive contains invalid records.");
    state.versions.set(version.id, { ...version });
  }
  return state;
}

async function readEnvelope(): Promise<EncryptedPayload | null> {
  const database = await openDocumentDatabase();
  return new Promise<EncryptedPayload | null>((resolve, reject) => {
    const transaction = database.transaction(ENCRYPTED_STORE, "readonly");
    const request = transaction.objectStore(ENCRYPTED_STORE).get(ENCRYPTED_KEY);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve((request.result as EncryptedPayload | undefined) ?? null);
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => reject(transaction.error);
  });
}

async function writeEnvelope(envelope: EncryptedPayload): Promise<void> {
  const database = await openDocumentDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(ENCRYPTED_STORE, "readwrite");
    const request = transaction.objectStore(ENCRYPTED_STORE).put(envelope, ENCRYPTED_KEY);
    request.onerror = () => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
    transaction.oncomplete = () => resolve();
  }).finally(() => database.close());
}

export function createEncryptedDocumentStorage(vaultId: string, key: CryptoKey): EncryptedDocumentStorage {
  const aad = `dpriv:vault:${vaultId}:record:document-state:1`;
  let queue = Promise.resolve();

  const run = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = queue.then(operation);
    queue = next.then(() => undefined, () => undefined);
    return next;
  };

  const readState = () => run(async () => {
    const envelope = await readEnvelope();
    if (!envelope) return emptyState();
    try {
      return payloadToState(await decryptJson<VaultStatePayload>(key, envelope));
    } catch (error) {
      if (error instanceof DocumentServiceError) throw error;
      throw new DocumentServiceError("VAULT_ERROR", "The encrypted document store could not be authenticated.");
    }
  });

  const hasStateEnvelope = () => run(async () => Boolean(await readEnvelope()));

  const replaceState = (state: MutableDocumentStorageState) => run(async () => {
    try {
      await writeEnvelope(await encryptJson(key, stateToPayload(state), aad));
    } catch (error) {
      if (error instanceof DocumentServiceError) throw error;
      throw new DocumentServiceError("VAULT_ERROR", "The encrypted document store could not be written.");
    }
  });

  return {
    readState,
    replaceState,
    hasStateEnvelope,
    async transact<T>(operation: (state: MutableDocumentStorageState) => T): Promise<T> {
      return run(async () => {
        try {
          const envelope = await readEnvelope();
          const state = envelope ? payloadToState(await decryptJson<VaultStatePayload>(key, envelope)) : emptyState();
          const result = operation(state);
          await writeEnvelope(await encryptJson(key, stateToPayload(state), aad));
          return result;
        } catch (error) {
          if (error instanceof DocumentServiceError) throw error;
          throw new DocumentServiceError("VAULT_ERROR", "The encrypted document store could not be authenticated.");
        }
      });
    },
  };
}

/** In-memory encrypted adapter used by crypto/storage tests; browser persistence uses the IndexedDB adapter above. */
export function createMemoryEncryptedDocumentStorage(vaultId: string, key: CryptoKey): EncryptedDocumentStorage {
  const aad = `dpriv:vault:${vaultId}:record:document-state:1`;
  let envelope: EncryptedPayload | null = null;
  let queue = Promise.resolve();
  const run = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = queue.then(operation);
    queue = next.then(() => undefined, () => undefined);
    return next;
  };
  const readState = () => run(async () => envelope ? payloadToState(await decryptJson<VaultStatePayload>(key, envelope)) : emptyState());
  const replaceState = (state: MutableDocumentStorageState) => run(async () => { envelope = await encryptJson(key, stateToPayload(state), aad); });
  const hasStateEnvelope = () => run(async () => envelope !== null);
  return {
    readState,
    replaceState,
    hasStateEnvelope,
    async transact<T>(operation: (state: MutableDocumentStorageState) => T): Promise<T> {
      return run(async () => {
        const state = envelope ? payloadToState(await decryptJson<VaultStatePayload>(key, envelope)) : emptyState();
        const result = operation(state);
        envelope = await encryptJson(key, stateToPayload(state), aad);
        return result;
      });
    },
  };
}

export function cloneDocumentState(state: MutableDocumentStorageState): MutableDocumentStorageState {
  return payloadToState(stateToPayload(state));
}
