import { DocumentServiceError, createIndexedDbDocumentStorage, type MutableDocumentStorageState } from "@/lib/document-service";
import { clearIndexedDbDocumentState } from "@/lib/document-service/storage";
import {
  createKdfMetadata,
  decryptJson,
  derivePasswordKey,
  encryptJson,
  formatRecoveryKey,
  generateRecoveryKey,
  generateVaultDataKey,
  generateVaultId,
  importWorkingDataKey,
  keyFromRecoveryKey,
  normalizeRecoveryKey,
  unwrapRawDataKey,
  validateKdfMetadata,
  wrapRawDataKey,
  VaultCryptoError,
} from "./crypto";
import { createEncryptedDocumentStorage, payloadToState, stateToPayload } from "./encrypted-storage";
import { readVaultMetadata, writeVaultAndEncryptedState, writeVaultMetadata } from "./metadata-storage";
import { vaultRuntime } from "./runtime";
import type {
  BackupManifest,
  BackupRestoreOptions,
  EncryptedBackupFile,
  VaultMetadata,
  VaultProgress,
  VaultSetupResult,
} from "./types";

const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

interface PendingSetup {
  metadata: VaultMetadata;
  dataKey: CryptoKey;
  rawDataKey: Uint8Array;
  recoveryKey: string;
}

interface PendingRecoveryRotation {
  metadata: VaultMetadata;
  rawDataKey: Uint8Array;
  dataKey: CryptoKey;
  recoveryKey: string;
}

function now(): string {
  return new Date().toISOString();
}

function safeVaultError(error: unknown, fallback: string): DocumentServiceError {
  if (error instanceof DocumentServiceError) return error;
  if (error instanceof VaultCryptoError) return new DocumentServiceError("VAULT_ERROR", error.message);
  return new DocumentServiceError("VAULT_ERROR", fallback);
}

function wrapperAad(vaultId: string, type: "password" | "recovery"): string {
  return `dpriv:vault:${vaultId}:key-wrapper:${type}:1`;
}

function backupAad(vaultId: string, type: "archive" | "manifest"): string {
  return `dpriv:vault:${vaultId}:backup:${type}:1`;
}

function countState(state: MutableDocumentStorageState): BackupManifest {
  return {
    schemaVersion: 1,
    documentCount: state.documents.size,
    folderCount: state.folders.size,
    versionCount: state.versions.size,
    exportedAt: now(),
  };
}

function cloneState(state: MutableDocumentStorageState): MutableDocumentStorageState {
  return {
    documents: new Map([...state.documents].map(([id, value]) => [id, { ...value }])),
    folders: new Map([...state.folders].map(([id, value]) => [id, { ...value }])),
    versions: new Map([...state.versions].map(([id, value]) => [id, { ...value }])),
  };
}

function sameState(left: MutableDocumentStorageState, right: MutableDocumentStorageState): boolean {
  const normalized = (state: MutableDocumentStorageState) => JSON.stringify({
    documents: [...state.documents.values()].sort((a, b) => a.id.localeCompare(b.id)),
    folders: [...state.folders.values()].sort((a, b) => a.id.localeCompare(b.id)),
    versions: [...state.versions.values()].sort((a, b) => a.id.localeCompare(b.id)),
  });
  return normalized(left) === normalized(right);
}

function validateBackup(value: unknown, serializedLength: number): EncryptedBackupFile {
  if (serializedLength > MAX_BACKUP_BYTES) throw new DocumentServiceError("VAULT_ERROR", "This backup is larger than the supported 100 MB limit.");
  if (!value || typeof value !== "object") throw new DocumentServiceError("VAULT_ERROR", "The backup file is not valid JSON.");
  const backup = value as Partial<EncryptedBackupFile>;
  if (backup.format !== "DPRIV_ENCRYPTED_BACKUP" || backup.formatVersion !== 1 || typeof backup.vaultId !== "string") {
    throw new DocumentServiceError("VAULT_ERROR", "This backup format is unsupported.");
  }
  if (!backup.kdf || !backup.passwordWrapper || !backup.recoveryWrapper || !backup.archive || !backup.manifest) {
    throw new DocumentServiceError("VAULT_ERROR", "The backup is missing authenticated vault metadata.");
  }
  try {
    validateKdfMetadata(backup.kdf);
  } catch (error) {
    throw safeVaultError(error, "The backup KDF parameters are unsupported.");
  }
  return backup as EncryptedBackupFile;
}

function validateCounts(state: MutableDocumentStorageState, manifest: BackupManifest): void {
  if (
    manifest.schemaVersion !== 1 ||
    state.documents.size !== manifest.documentCount ||
    state.folders.size !== manifest.folderCount ||
    state.versions.size !== manifest.versionCount
  ) throw new DocumentServiceError("VAULT_ERROR", "The backup record counts do not match its manifest.");
  for (const version of state.versions.values()) {
    if (!state.documents.has(version.documentId)) throw new DocumentServiceError("VAULT_ERROR", "The backup contains a version without its document.");
  }
  for (const document of state.documents.values()) {
    if (document.folderId !== null && !state.folders.has(document.folderId)) throw new DocumentServiceError("VAULT_ERROR", "The backup contains a document without its folder.");
  }
}

async function readPlainState(): Promise<MutableDocumentStorageState> {
  const storage = createIndexedDbDocumentStorage();
  return storage.transact((state) => cloneState(state));
}

export class VaultService {
  private pendingSetup: PendingSetup | null = null;
  private pendingRecoveryRotation: PendingRecoveryRotation | null = null;
  private activeRawKey: Uint8Array | null = null;

  async getSnapshot() {
    await vaultRuntime.ensureReady();
    return vaultRuntime.getSnapshot();
  }

  async prepareVault(password: string, confirmation: string): Promise<VaultSetupResult> {
    await vaultRuntime.ensureReady();
    if (password.length < 8) throw new DocumentServiceError("INVALID_INPUT", "Use at least 8 characters for the vault password.");
    if (password !== confirmation) throw new DocumentServiceError("INVALID_INPUT", "The passwords do not match.");
    if (vaultRuntime.getSnapshot().configured || await readVaultMetadata()) throw new DocumentServiceError("VAULT_ERROR", "A vault is already configured.");
    try {
      const vaultId = generateVaultId();
      const kdf = createKdfMetadata();
      const passwordKey = await derivePasswordKey(password, kdf);
      const generated = await generateVaultDataKey();
      const recoveryKey = generateRecoveryKey();
      const recoveryCryptoKey = await keyFromRecoveryKey(recoveryKey);
      const metadata: VaultMetadata = {
        schemaVersion: 1,
        vaultId,
        createdAt: now(),
        updatedAt: now(),
        status: "migrating",
        kdf,
        passwordWrapper: await wrapRawDataKey(generated.raw, passwordKey, wrapperAad(vaultId, "password")),
        recoveryWrapper: await wrapRawDataKey(generated.raw, recoveryCryptoKey, wrapperAad(vaultId, "recovery")),
        lastBackupAt: null,
      };
      this.pendingSetup = { metadata, dataKey: generated.key, rawDataKey: generated.raw, recoveryKey };
      return { recoveryKey: formatRecoveryKey(recoveryKey) };
    } catch (error) {
      throw safeVaultError(error, "The vault could not be prepared.");
    }
  }

  async completeVaultSetup(onProgress?: (progress: VaultProgress) => void): Promise<void> {
    const pending = this.pendingSetup;
    if (!pending) throw new DocumentServiceError("VAULT_ERROR", "Prepare the vault before completing setup.");
    this.pendingSetup = null;
    try {
      await writeVaultMetadata(pending.metadata);
      vaultRuntime.setMetadataLocked(pending.metadata);
      onProgress?.({ phase: "encrypting", completed: 0, total: 1 });
      const plainState = await readPlainState();
      const encrypted = createEncryptedDocumentStorage(pending.metadata.vaultId, pending.dataKey);
      await encrypted.replaceState(plainState);
      onProgress?.({ phase: "verifying", completed: 0, total: 1 });
      const verified = await encrypted.readState();
      if (!sameState(verified, plainState)) {
        throw new DocumentServiceError("VAULT_ERROR", "Vault migration verification failed; original documents were kept.");
      }
      await clearIndexedDbDocumentState();
      const remaining = await readPlainState();
      if (remaining.documents.size || remaining.folders.size || remaining.versions.size) throw new DocumentServiceError("VAULT_ERROR", "Plaintext migration cleanup could not be verified.");
      onProgress?.({ phase: "finalizing", completed: 1, total: 1 });
      const ready = { ...pending.metadata, status: "ready" as const, updatedAt: now() };
      await writeVaultMetadata(ready);
      this.activeRawKey = pending.rawDataKey;
      vaultRuntime.setUnlocked(ready, pending.dataKey);
    } catch (error) {
      throw safeVaultError(error, "Vault setup failed. Your original documents were kept when possible.");
    }
  }

  async unlock(password: string): Promise<void> {
    await vaultRuntime.ensureReady();
    const metadata = await readVaultMetadata();
    if (!metadata) throw new DocumentServiceError("VAULT_NOT_CONFIGURED", "No vault has been configured.");
    if (metadata.status === "migrating") return this.resumeMigration(password);
    try {
      const passwordKey = await derivePasswordKey(password, metadata.kdf);
      const rawDataKey = await unwrapRawDataKey(metadata.passwordWrapper, passwordKey);
      const dataKey = await importWorkingDataKey(rawDataKey);
      const encrypted = createEncryptedDocumentStorage(metadata.vaultId, dataKey);
      if (!await encrypted.hasStateEnvelope()) throw new DocumentServiceError("VAULT_ERROR", "The encrypted document store is missing.");
      await encrypted.readState();
      this.activeRawKey = rawDataKey;
      vaultRuntime.setUnlocked(metadata, dataKey);
    } catch (error) {
      throw safeVaultError(error, "The password could not unlock this vault.");
    }
  }

  async resumeMigration(password: string): Promise<void> {
    const metadata = await readVaultMetadata();
    if (!metadata || metadata.status !== "migrating") throw new DocumentServiceError("VAULT_ERROR", "There is no interrupted migration to resume.");
    try {
      const passwordKey = await derivePasswordKey(password, metadata.kdf);
      const rawDataKey = await unwrapRawDataKey(metadata.passwordWrapper, passwordKey);
      const dataKey = await importWorkingDataKey(rawDataKey);
      const encrypted = createEncryptedDocumentStorage(metadata.vaultId, dataKey);
      const existingEncrypted = await encrypted.readState();
      const hasEncryptedState = await encrypted.hasStateEnvelope();
      const plain = await readPlainState();
      const state = hasEncryptedState ? existingEncrypted : plain;
      await encrypted.replaceState(state);
      const verified = await encrypted.readState();
      if (!sameState(verified, state)) throw new DocumentServiceError("VAULT_ERROR", "Migration verification failed.");
      await clearIndexedDbDocumentState();
      const ready = { ...metadata, status: "ready" as const, updatedAt: now() };
      await writeVaultMetadata(ready);
      this.activeRawKey = rawDataKey;
      vaultRuntime.setUnlocked(ready, dataKey);
    } catch (error) {
      throw safeVaultError(error, "The interrupted migration could not be resumed.");
    }
  }

  async recoverWithKey(recoveryKey: string, newPassword: string, confirmation: string): Promise<void> {
    await vaultRuntime.ensureReady();
    if (newPassword.length < 8) throw new DocumentServiceError("INVALID_INPUT", "Use at least 8 characters for the new vault password.");
    if (newPassword !== confirmation) throw new DocumentServiceError("INVALID_INPUT", "The new passwords do not match.");
    const metadata = await readVaultMetadata();
    if (!metadata) throw new DocumentServiceError("VAULT_NOT_CONFIGURED", "No vault has been configured.");
    try {
      const recoveryCryptoKey = await keyFromRecoveryKey(normalizeRecoveryKey(recoveryKey));
      const rawDataKey = await unwrapRawDataKey(metadata.recoveryWrapper, recoveryCryptoKey);
      const dataKey = await importWorkingDataKey(rawDataKey);
      const kdf = createKdfMetadata();
      const passwordKey = await derivePasswordKey(newPassword, kdf);
      const updated = { ...metadata, kdf, passwordWrapper: await wrapRawDataKey(rawDataKey, passwordKey, wrapperAad(metadata.vaultId, "password")), status: "ready" as const, updatedAt: now() };
      await writeVaultMetadata(updated);
      this.activeRawKey = rawDataKey;
      vaultRuntime.setUnlocked(updated, dataKey);
    } catch (error) {
      throw safeVaultError(error, "The recovery key could not unlock this vault.");
    }
  }

  async changePassword(newPassword: string, confirmation: string): Promise<void> {
    if (newPassword.length < 8) throw new DocumentServiceError("INVALID_INPUT", "Use at least 8 characters for the new vault password.");
    if (newPassword !== confirmation) throw new DocumentServiceError("INVALID_INPUT", "The new passwords do not match.");
    const metadata = await readVaultMetadata();
    if (!metadata) throw new DocumentServiceError("VAULT_NOT_CONFIGURED", "No vault has been configured.");
    try {
      const dataKey = vaultRuntime.getActiveKey();
      const rawDataKey = this.activeRawKey;
      if (!rawDataKey) throw new DocumentServiceError("VAULT_LOCKED", "Unlock the vault before changing its password.");
      const kdf = createKdfMetadata();
      const passwordKey = await derivePasswordKey(newPassword, kdf);
      const updated = { ...metadata, kdf, passwordWrapper: await wrapRawDataKey(rawDataKey, passwordKey, wrapperAad(metadata.vaultId, "password")), updatedAt: now() };
      await writeVaultMetadata(updated);
      this.activeRawKey = rawDataKey;
      vaultRuntime.setUnlocked(updated, dataKey);
    } catch (error) {
      throw safeVaultError(error, "The password could not be changed.");
    }
  }

  async rotateRecoveryKey(): Promise<string> {
    const prepared = await this.prepareRecoveryRotation();
    await this.completeRecoveryRotation();
    return prepared;
  }

  async prepareRecoveryRotation(): Promise<string> {
    const metadata = await readVaultMetadata();
    if (!metadata) throw new DocumentServiceError("VAULT_NOT_CONFIGURED", "No vault has been configured.");
    try {
      const dataKey = vaultRuntime.getActiveKey();
      const rawDataKey = this.activeRawKey;
      if (!rawDataKey) throw new DocumentServiceError("VAULT_LOCKED", "Unlock the vault before rotating recovery.");
      const recoveryKey = generateRecoveryKey();
      const recoveryCryptoKey = await keyFromRecoveryKey(recoveryKey);
      const updated = { ...metadata, recoveryWrapper: await wrapRawDataKey(rawDataKey, recoveryCryptoKey, wrapperAad(metadata.vaultId, "recovery")), updatedAt: now() };
      this.pendingRecoveryRotation = { metadata: updated, rawDataKey, dataKey, recoveryKey };
      return formatRecoveryKey(recoveryKey);
    } catch (error) {
      throw safeVaultError(error, "The recovery key could not be prepared.");
    }
  }

  async completeRecoveryRotation(): Promise<void> {
    const pending = this.pendingRecoveryRotation;
    if (!pending) throw new DocumentServiceError("VAULT_ERROR", "Prepare a recovery-key rotation first.");
    this.pendingRecoveryRotation = null;
    try {
      const updated = pending.metadata;
      await writeVaultMetadata(updated);
      this.activeRawKey = pending.rawDataKey;
      vaultRuntime.setUnlocked(updated, pending.dataKey);
    } catch (error) {
      throw safeVaultError(error, "The recovery key could not be saved.");
    }
  }

  lock(): void {
    this.activeRawKey = null;
    vaultRuntime.lock();
  }

  async exportBackup(): Promise<{ filename: string; content: string; size: number }> {
    const metadata = await readVaultMetadata();
    if (!metadata) throw new DocumentServiceError("VAULT_NOT_CONFIGURED", "No vault has been configured.");
    try {
      const dataKey = vaultRuntime.getActiveKey();
      const state = await vaultRuntime.getEncryptedStorage().readState();
      const manifest = countState(state);
      const exportedAt = manifest.exportedAt;
      const archive = await encryptJson(dataKey, stateToPayload(state), backupAad(metadata.vaultId, "archive"));
      const encryptedManifest = await encryptJson(dataKey, manifest, backupAad(metadata.vaultId, "manifest"));
      const backup: EncryptedBackupFile = { format: "DPRIV_ENCRYPTED_BACKUP", formatVersion: 1, vaultId: metadata.vaultId, exportedAt, kdf: metadata.kdf, passwordWrapper: metadata.passwordWrapper, recoveryWrapper: metadata.recoveryWrapper, archive, manifest: encryptedManifest };
      const content = JSON.stringify(backup);
      const updated = { ...metadata, lastBackupAt: exportedAt, updatedAt: now() };
      await writeVaultMetadata(updated);
      vaultRuntime.setUnlocked(updated, dataKey);
      return { filename: `dpriv-vault-${exportedAt.slice(0, 10)}.dpriv`, content, size: new Blob([content]).size };
    } catch (error) {
      throw safeVaultError(error, "The encrypted backup could not be created.");
    }
  }

  async restoreBackup(source: Blob | string, options: BackupRestoreOptions): Promise<void> {
    let content: string;
    try {
      content = typeof source === "string" ? source : await source.text();
    } catch {
      throw new DocumentServiceError("VAULT_ERROR", "The backup file could not be read.");
    }
    let backup: EncryptedBackupFile;
    try {
      backup = validateBackup(JSON.parse(content) as unknown, content.length);
    } catch (error) {
      throw safeVaultError(error, "The backup file is invalid or corrupted.");
    }
    const currentMetadata = await readVaultMetadata();
    const plainState = await readPlainState();
    if ((currentMetadata || plainState.documents.size || plainState.folders.size || plainState.versions.size) && !options.replaceExisting) {
      throw new DocumentServiceError("VAULT_ERROR", "Existing local data was found. Confirm replacement before restoring this backup.");
    }
    try {
      const rawDataKey = options.password
        ? await unwrapRawDataKey(backup.passwordWrapper, await derivePasswordKey(options.password, backup.kdf))
        : options.recoveryKey
          ? await unwrapRawDataKey(backup.recoveryWrapper, await keyFromRecoveryKey(normalizeRecoveryKey(options.recoveryKey)))
          : (() => { throw new DocumentServiceError("INVALID_INPUT", "Enter the backup password or recovery key."); })();
      const dataKey = await importWorkingDataKey(rawDataKey);
      const payload = await decryptJson<ReturnType<typeof stateToPayload>>(dataKey, backup.archive);
      const manifest = await decryptJson<BackupManifest>(dataKey, backup.manifest);
      const state = payloadToState(payload);
      validateCounts(state, manifest);
      const metadata: VaultMetadata = { schemaVersion: 1, vaultId: backup.vaultId, createdAt: now(), updatedAt: now(), status: "ready", kdf: backup.kdf, passwordWrapper: backup.passwordWrapper, recoveryWrapper: backup.recoveryWrapper, lastBackupAt: backup.exportedAt };
      const envelope = await encryptJson(dataKey, stateToPayload(state), `dpriv:vault:${backup.vaultId}:record:document-state:1`);
      const verified = payloadToState(await decryptJson<ReturnType<typeof stateToPayload>>(dataKey, envelope));
      validateCounts(verified, manifest);
      await writeVaultAndEncryptedState(metadata, envelope, true);
      this.activeRawKey = rawDataKey;
      vaultRuntime.setUnlocked(metadata, dataKey);
    } catch (error) {
      throw safeVaultError(error, "The backup could not be authenticated or restored.");
    }
  }

  async requestPersistentStorage(): Promise<boolean> {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    return navigator.storage.persist();
  }

  async estimateStorage(): Promise<StorageEstimate | null> {
    if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
    return navigator.storage.estimate();
  }

}

export const vaultService = new VaultService();
