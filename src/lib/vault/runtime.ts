import { DocumentServiceError } from "@/lib/document-service";
import type { DocumentStorage, MutableDocumentStorageState } from "@/lib/document-service";
import { createIndexedDbDocumentStorage } from "@/lib/document-service";
import { createEncryptedDocumentStorage, type EncryptedDocumentStorage } from "./encrypted-storage";
import { readVaultMetadata } from "./metadata-storage";
import type { VaultMetadata, VaultSnapshot } from "./types";

class LockedDocumentStorage implements DocumentStorage {
  async transact<T>(operation: (state: MutableDocumentStorageState) => T): Promise<T> {
    void operation;
    throw new DocumentServiceError("VAULT_LOCKED", "Unlock the vault before accessing documents.");
  }
}

const lockedStorage = new LockedDocumentStorage();

class VaultRuntime {
  private storage: DocumentStorage = createIndexedDbDocumentStorage();
  private encryptedStorage: EncryptedDocumentStorage | null = null;
  private key: CryptoKey | null = null;
  private metadata: VaultMetadata | null = null;
  private snapshot: VaultSnapshot = { status: "loading", configured: false, unlocked: false, metadata: null };
  private listeners = new Set<() => void>();
  private ready: Promise<void> | null = null;

  async ensureReady(): Promise<void> {
    this.ready ??= this.initialize();
    return this.ready;
  }

  private async initialize(): Promise<void> {
    try {
      const metadata = await readVaultMetadata();
      this.metadata = metadata;
      if (metadata) {
        this.storage = lockedStorage;
        this.snapshot = {
          status: metadata.status === "migrating" ? "migrating" : "locked",
          configured: true,
          unlocked: false,
          metadata,
        };
      } else {
        this.snapshot = { status: "unconfigured", configured: false, unlocked: false, metadata: null };
      }
    } catch {
      this.snapshot = { status: "unconfigured", configured: false, unlocked: false, metadata: null };
    }
    this.notify();
  }

  async transact<T>(operation: (state: MutableDocumentStorageState) => T): Promise<T> {
    await this.ensureReady();
    return this.storage.transact(operation);
  }

  setUnlocked(metadata: VaultMetadata, key: CryptoKey): void {
    this.metadata = metadata;
    this.key = key;
    this.encryptedStorage = createEncryptedDocumentStorage(metadata.vaultId, key);
    this.storage = this.encryptedStorage;
    this.snapshot = { status: "unlocked", configured: true, unlocked: true, metadata };
    this.notify();
  }

  setMetadataLocked(metadata: VaultMetadata): void {
    this.metadata = metadata;
    this.key = null;
    this.encryptedStorage = null;
    this.storage = lockedStorage;
    this.snapshot = {
      status: metadata.status === "migrating" ? "migrating" : "locked",
      configured: true,
      unlocked: false,
      metadata,
    };
    this.notify();
  }

  setUnconfigured(): void {
    this.metadata = null;
    this.key = null;
    this.encryptedStorage = null;
    this.storage = createIndexedDbDocumentStorage();
    this.snapshot = { status: "unconfigured", configured: false, unlocked: false, metadata: null };
    this.notify();
  }

  lock(): void {
    if (!this.metadata) return;
    this.setMetadataLocked(this.metadata);
  }

  getActiveKey(): CryptoKey {
    if (!this.key) throw new DocumentServiceError("VAULT_LOCKED", "Unlock the vault before accessing its key.");
    return this.key;
  }

  getEncryptedStorage(): EncryptedDocumentStorage {
    if (!this.encryptedStorage) throw new DocumentServiceError("VAULT_LOCKED", "Unlock the vault before accessing documents.");
    return this.encryptedStorage;
  }

  getSnapshot(): VaultSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }
}

export const vaultRuntime = new VaultRuntime();

export function createRuntimeDocumentStorage(): DocumentStorage {
  return { transact: (operation) => vaultRuntime.transact(operation) };
}

export function getVaultSnapshot(): VaultSnapshot {
  return vaultRuntime.getSnapshot();
}

export function subscribeVault(listener: () => void): () => void {
  return vaultRuntime.subscribe(listener);
}
