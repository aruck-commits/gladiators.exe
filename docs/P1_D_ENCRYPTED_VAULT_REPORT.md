# DPRIV P1-D — Encrypted Local Vault, Backup and Recovery

## Implemented

- Browser-local vault setup with a random 256-bit vault data-encryption key.
- AES-256-GCM encryption with a fresh 96-bit IV for each encrypted state or backup payload and
  authenticated additional data binding the vault, record type and schema version.
- Password wrapping with PBKDF2-HMAC-SHA-256, a unique 128-bit salt and 600,000 iterations.
  Argon2id was not added because a compatible maintained browser implementation was not already
  present and this milestone avoids an unvalidated cryptographic dependency.
- Independent random 256-bit recovery keys. Raw recovery keys are displayed only during setup or
  rotation and are never written to IndexedDB, localStorage, sessionStorage or backup metadata.
- Password change re-wraps the same data key; it does not re-encrypt document records.
- Recovery-key access recovery sets a new password while preserving the same data key and records.
- Manual lock and 15-minute inactivity auto-lock. The application uses a typed `VAULT_LOCKED`
  error for document access while locked.
- Existing P1-A documents migrate from plaintext `state/root` to an authenticated encrypted
  envelope. Migration verifies encrypted counts before deleting plaintext state. Interrupted
  migrations remain marked `migrating` and can be resumed with the original password.
- Encrypted `.dpriv` backup export with encrypted archive and manifest. Restore authenticates with
  the password or recovery key, validates schema/counts/relationships and requires explicit
  replacement confirmation for existing data.
- `/vault` UI for setup, recovery-key save confirmation, unlock, lock, password changes, recovery
  rotation, storage estimate, backup export and restore.

## Storage and key hierarchy

```text
master password --PBKDF2--> password wrapping key --AES-GCM--> vault data key
recovery key ------------------------------AES-GCM----------> vault data key
vault data key --AES-GCM + AAD--> encrypted document state / backup archive / manifest
```

The active CryptoKey is imported as non-extractable for document operations. Raw 256-bit material
exists only in short-lived in-memory setup/unlock state when a wrapper must be replaced; it is
never persisted. IndexedDB stores only vault metadata, encrypted wrappers and one encrypted state
envelope. There is no plaintext title/content search index.

## Backup format

The `.dpriv` file is JSON with `format: DPRIV_ENCRYPTED_BACKUP`, `formatVersion: 1`, vault ID,
KDF metadata, encrypted password and recovery wrappers, and independently authenticated encrypted
`archive` and `manifest` payloads. The archive contains serialized documents, folders and version
snapshots. Titles, content, folder names and filenames are not present as plaintext in the file.

Restore rejects unsupported versions, malformed JSON, oversized input, invalid KDF parameters,
authentication failures, count mismatches, missing folder relationships and versions without a
document. Existing local data cannot be replaced unless the caller explicitly confirms it.

## Threat model and limitations

This protects records at rest from ordinary IndexedDB inspection and detects tampered ciphertext.
It does not protect plaintext while the vault is unlocked, against a compromised browser or OS,
malicious extensions, memory inspection, screenshots or backup-key disclosure. JavaScript cannot
guarantee zeroization of every string/object already created, and deleting IndexedDB records is
not a forensic secure-erasure guarantee. Browser storage persistence and quota are controlled by
the browser; the Storage API estimate is informational only. If both password and recovery key are
lost, DPRIV cannot recover the vault.

No external security audit, FIPS certification, cloud synchronization, account reset, passkey
authentication or online backup is claimed.

PBKDF2 uses the browser's asynchronous Web Crypto implementation. A dedicated KDF worker was not
added because this project has no shared worker/runtime boundary yet; slow devices may still show
a noticeable unlock delay.

## Tests and verification

Added tests cover AES-GCM round trips, fresh IVs, AAD mismatch, tamper rejection, weak KDF
metadata rejection, wrong-password rejection, recovery-key unwrap and document-service operation
through an encrypted adapter. The browser IndexedDB migration and backup restore need manual
verification because the automated jsdom suite does not emulate a browser's native IndexedDB.

Run:

```text
npx.cmd vitest run --testTimeout=15000
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

## Manual verification

1. Open `/documents`, create a synthetic document and folder, edit it, create a trash item and
   confirm version history exists.
2. Open `/vault`, create a password and save/download the displayed recovery key.
3. Confirm setup. Verify Documents still opens and edits after migration.
4. In browser DevTools Application → IndexedDB, inspect `dpriv-document-management`: `state/root`
   should be absent and `encrypted/root` should contain ciphertext, not the synthetic title/content.
5. Lock the vault, confirm Documents/Trash operations report locked access, then unlock again.
6. Wait 15 minutes to confirm inactivity lock.
7. Change the password, lock, and confirm the new password unlocks while the old password fails.
8. Rotate the recovery key, save the new key and confirm the old key no longer recovers access.
9. Export a `.dpriv` backup. In a fresh browser profile, restore it with the password and verify
   documents, folders, versions and trash records.
10. Repeat restore using the recovery key, then modify one backup byte and confirm restore is
    rejected without modifying local data.
