export { VaultService, vaultService } from "./service";
export { getVaultSnapshot, subscribeVault, vaultRuntime } from "./runtime";
export { VaultCryptoError } from "./crypto";
export {
  createKdfMetadata,
  decodeBase64Url,
  decryptJson,
  derivePasswordKey,
  encryptJson,
  encodeBase64Url,
  generateVaultDataKey,
  importWorkingDataKey,
  unwrapRawDataKey,
  wrapRawDataKey,
} from "./crypto";
export type {
  BackupRestoreOptions,
  EncryptedBackupFile,
  EncryptedKeyWrapper,
  EncryptedPayload,
  KdfMetadata,
  VaultMetadata,
  VaultProgress,
  VaultSetupResult,
  VaultSnapshot,
} from "./types";
