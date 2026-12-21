export { VaultService, vaultService } from "./service";
export { getVaultSnapshot, subscribeVault, vaultRuntime } from "./runtime";
export { VaultCryptoError } from "./crypto";
export type {
  BackupRestoreOptions,
  EncryptedBackupFile,
  KdfMetadata,
  VaultMetadata,
  VaultProgress,
  VaultSetupResult,
  VaultSnapshot,
} from "./types";
