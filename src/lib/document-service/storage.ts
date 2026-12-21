import { DocumentServiceError } from "./errors";
import type {
  DocumentRecord,
  DocumentStorage,
  DocumentVersion,
  FolderRecord,
  MutableDocumentStorageState,
} from "./types";

const DATABASE_NAME = "dpriv-document-management";
const DATABASE_VERSION = 1;
const STATE_STORE = "state";
const STATE_KEY = "root";

interface PersistedState {
  documents: DocumentRecord[];
  folders: FolderRecord[];
  versions: DocumentVersion[];
}

function emptyState(): MutableDocumentStorageState {
  return {
    documents: new Map(),
    folders: new Map(),
    versions: new Map(),
  };
}

function toPersistedState(state: MutableDocumentStorageState): PersistedState {
  return {
    documents: [...state.documents.values()],
    folders: [...state.folders.values()],
    versions: [...state.versions.values()],
  };
}

function fromPersistedState(value: unknown): MutableDocumentStorageState {
  const state = emptyState();
  if (!value || typeof value !== "object") return state;

  const persisted = value as Partial<PersistedState>;
  for (const document of persisted.documents ?? []) {
    if (document && typeof document.id === "string") {
      state.documents.set(document.id, document);
    }
  }
  for (const folder of persisted.folders ?? []) {
    if (folder && typeof folder.id === "string") {
      state.folders.set(folder.id, folder);
    }
  }
  for (const version of persisted.versions ?? []) {
    if (version && typeof version.id === "string") {
      state.versions.set(version.id, version);
    }
  }
  return state;
}

function cloneState(state: MutableDocumentStorageState): MutableDocumentStorageState {
  return {
    documents: new Map(
      [...state.documents].map(([id, document]) => [id, { ...document }])
    ),
    folders: new Map(
      [...state.folders].map(([id, folder]) => [id, { ...folder }])
    ),
    versions: new Map(
      [...state.versions].map(([id, version]) => [id, { ...version }])
    ),
  };
}

export function createMemoryDocumentStorage(
  seed?: Partial<PersistedState>
): DocumentStorage {
  let current = fromPersistedState(seed ?? {});

  return {
    async transact<T>(operation: (state: MutableDocumentStorageState) => T) {
      const working = cloneState(current);
      const result = operation(working);
      current = working;
      return result;
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(
      new DocumentServiceError(
        "STORAGE_UNAVAILABLE",
        "IndexedDB is not available in this browser context."
      )
    );
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onerror = () =>
      reject(
        new DocumentServiceError(
          "STORAGE_ERROR",
          "The local document store could not be opened."
        )
      );
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STATE_STORE)) {
        request.result.createObjectStore(STATE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export function createIndexedDbDocumentStorage(): DocumentStorage {
  return {
    async transact<T>(operation: (state: MutableDocumentStorageState) => T) {
      const database = await openDatabase();
      return new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STATE_STORE, "readwrite");
        const store = transaction.objectStore(STATE_STORE);
        let result: T;
        let settled = false;

        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          reject(
            error instanceof DocumentServiceError
              ? error
              : new DocumentServiceError(
                  "STORAGE_ERROR",
                  "The local document store could not complete the operation."
                )
          );
        };

        transaction.onerror = () => fail(transaction.error);
        transaction.onabort = () => fail(transaction.error);
        transaction.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve(result);
          }
          database.close();
        };

        const request = store.get(STATE_KEY);
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          try {
            const state = fromPersistedState(request.result);
            result = operation(state);
            store.put(toPersistedState(state), STATE_KEY);
          } catch (error) {
            fail(error);
            transaction.abort();
          }
        };
      });
    },
  };
}
