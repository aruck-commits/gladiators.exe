import type { MutableDocumentStorageState } from "@/lib/document-service";

export const VAULT_SCHEMA_VERSION = 1 as const;
export const BACKUP_FORMAT_VERSION = 1 as const;
export const PBKDF2_ITERATIONS = 600_000;
export const VAULT_AUTO_LOCK_MS = 15 * 60 * 1000;

export type VaultMetadataStatus = "migrating" | "ready";

export interface KdfMetadata {
  algorithm: "PBKDF2-HMAC-SHA-256";
  iterations: number;
  salt: string;
}

export interface EncryptedKeyWrapper {
  algorithm: "AES-256-GCM";
  iv: string;
  ciphertext: string;
  aad: string;
}

export interface EncryptedPayload {
  algorithm: "AES-256-GCM";
  iv: string;
  ciphertext: string;
  aad: string;
}

export interface VaultMetadata {
  schemaVersion: typeof VAULT_SCHEMA_VERSION;
  vaultId: string;
  createdAt: string;
  updatedAt: string;
  status: VaultMetadataStatus;
  kdf: KdfMetadata;
  passwordWrapper: EncryptedKeyWrapper;
  recoveryWrapper: EncryptedKeyWrapper;
  lastBackupAt: string | null;
}

export interface VaultSnapshot {
  status: "loading" | "unconfigured" | "locked" | "unlocked" | "migrating";
  configured: boolean;
  unlocked: boolean;
  metadata: VaultMetadata | null;
}

export interface VaultSetupResult {
  recoveryKey: string;
}

export interface VaultProgress {
  phase: "preparing" | "encrypting" | "verifying" | "finalizing";
  completed: number;
  total: number;
}

export interface BackupManifest {
  schemaVersion: typeof VAULT_SCHEMA_VERSION;
  documentCount: number;
  folderCount: number;
  versionCount: number;
  exportedAt: string;
}

export interface EncryptedBackupFile {
  format: "DPRIV_ENCRYPTED_BACKUP";
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  vaultId: string;
  exportedAt: string;
  kdf: KdfMetadata;
  passwordWrapper: EncryptedKeyWrapper;
  recoveryWrapper: EncryptedKeyWrapper;
  archive: EncryptedPayload;
  manifest: EncryptedPayload;
}

export interface BackupRestoreOptions {
  password?: string;
  recoveryKey?: string;
  replaceExisting?: boolean;
}

export interface VaultStatePayload {
  documents: MutableDocumentStorageState["documents"] extends Map<string, infer T> ? T[] : never;
  folders: MutableDocumentStorageState["folders"] extends Map<string, infer T> ? T[] : never;
  versions: MutableDocumentStorageState["versions"] extends Map<string, infer T> ? T[] : never;
}
