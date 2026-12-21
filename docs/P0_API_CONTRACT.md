# DPRIV P0 API Contract

This is the single contract shared by the backend/core owner and frontend owner. The backend implementation must export this contract. The UI must import and use it; it must not duplicate detection or redaction code.

## Types

```ts
export type FindingCategory = 'EMAIL' | 'PHONE';

export interface SensitiveFinding {
  id: string;
  category: FindingCategory;
  value: string;
  start: number;
  end: number;
  detector: 'REGEX';
}

export interface CategoryCounts {
  EMAIL: number;
  PHONE: number;
}

export interface ScanResult {
  sourceText: string;
  findings: SensitiveFinding[];
  counts: CategoryCounts;
  warnings: string[];
}

export interface RedactionRequest {
  sourceText: string;
  findings: SensitiveFinding[];
  selectedFindingIds: string[];
  replacement?: string; // defaults to '[REDACTED]'
}

export interface RedactionResult {
  redactedText: string;
  redactedFindings: SensitiveFinding[];
  remainingFindings: SensitiveFinding[];
  counts: CategoryCounts;
  replacement: string;
}

export type PrivacyEngineErrorCode =
  | 'EMPTY_INPUT'
  | 'INPUT_TOO_LARGE'
  | 'INVALID_FINDING'
  | 'INVALID_SELECTION'
  | 'OVERLAPPING_FINDINGS'
  | 'SOURCE_MISMATCH';
```

## Required exported functions

```ts
export function scanText(input: string): ScanResult;

export function redactText(request: RedactionRequest): RedactionResult;

export function getHighlightedSegments(
  sourceText: string,
  findings: SensitiveFinding[]
): Array<{
  text: string;
  findingId?: string;
  category?: FindingCategory;
}>;
```

`getHighlightedSegments` may instead live in a UI utility if the backend owner documents that choice and both developers agree. Detection and redaction logic must stay in the privacy engine.

## Behaviour requirements

- `scanText` is deterministic and has no network or storage side effects.
- Finding `start` and `end` use JavaScript UTF-16 string offsets because the UI will use JavaScript string slicing. `end` is exclusive.
- Each occurrence receives its own finding, even when identical values repeat.
- Findings are sorted by ascending `start`, then ascending `end`.
- `counts` count occurrences, not distinct values.
- Email candidates take precedence over overlapping phone candidates.
- Phone detection uses conservative patterns and documented heuristics; false positives are possible and findings must be user-reviewable.
- `redactText` accepts only finding IDs that exist in the supplied finding list and source text.
- For every selected finding, require `sourceText.slice(start, end) === value`; otherwise throw/return `SOURCE_MISMATCH`.
- Reject overlapping ranges and duplicate IDs.
- Apply replacements in descending offset order so earlier offsets remain valid.
- Default replacement is exactly `[REDACTED]`.
- Return both redacted and remaining findings; do not mutate the request or source data.
- No source text or finding values may be logged.

## Error handling

Use a typed error class or a documented result union. The UI must display safe, understandable messages without exposing stack traces. Do not silently swallow invalid selections or stale findings.

## Frontend usage example

```ts
const scan = scanText(inputText);
setScanResult(scan);

const result = redactText({
  sourceText: inputText,
  findings: scan.findings,
  selectedFindingIds: selectedIds,
});
setRedactionResult(result);
```

## P1-A document management contract

P1-A extends the same browser-local boundary with a typed document service. The implementation
lives at `@/lib/document-service` and uses IndexedDB by default. It does not create a route
handler, server action, API request or telemetry path. The service stores document text only on
the user's device.

### Supported types

```ts
export type DocumentFileType = 'TXT' | 'MD';

export interface DocumentRecord {
  id: string;
  title: string;
  content: string;
  fileType: DocumentFileType;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  revision: number;
  version: number;
}

export interface FolderRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  revision: number;
}

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  title: string;
  content: string;
  fileType: DocumentFileType;
  createdAt: string;
}
```

### Service methods

```ts
import { createDocumentService } from '@/lib/document-service';

const documents = createDocumentService(); // browser: IndexedDB-backed

const folder = await documents.createFolder('College');
const document = await documents.createDocument({
  title: 'Notes',
  content: '', // empty documents are valid
  fileType: 'MD',
  folderId: folder.id,
});

const saved = await documents.updateDocument(
  document.id,
  document.revision,
  { content: '# Updated locally' },
);

const matches = await documents.listDocuments({
  search: 'updated',
  fileType: 'MD',
  dateField: 'updatedAt',
  dateFrom: '2026-01-01T00:00:00.000Z',
});

const versions = await documents.listVersions(saved.id);
const restored = await documents.restoreDocumentVersion(
  saved.id,
  versions.at(-1)!.id,
  saved.revision,
);
```

The remaining methods are `getDocument`, `deleteDocument`, `restoreDocument`,
`permanentlyDeleteDocument`, `listFolders`, `renameFolder`, `deleteFolder`, `restoreFolder`,
`permanentlyDeleteFolder`, `moveDocument`, `importDocument`, `exportDocument`, and
`createAutosave`. Delete operations are soft deletes unless the explicit permanent-delete method
is called for an item already in trash. Every mutating method
requires the caller's current `revision`; a stale revision throws `DocumentServiceError` with
code `CONFLICT` instead of overwriting a concurrent edit. Content/title changes create a new
immutable version snapshot. Restoring a snapshot creates a new version rather than deleting
history.

`createAutosave(documentId, revision, { debounceMs })` returns `schedule(update)`, `flush()` and
`cancel()`. The default debounce is 700 ms. An autosave conflict is reported through the returned
promise and optional `onError`; the controller does not retry against a newer revision silently.

### Import and export policy

`importDocument` accepts browser `File`-compatible objects with `.txt`, `.md` or `.markdown`
extensions and reads them with `File.text()`. `exportDocument` returns a typed filename, MIME type
and text payload for TXT/Markdown; the frontend can create a local Blob/download from that result.
PDF and DOCX import/export intentionally throw `UNSUPPORTED_FILE_TYPE`: this project does not
currently include a reliable, maintained conversion library, so no binary conversion is faked.

`createMemoryDocumentStorage()` is provided for tests and non-browser callers. It uses the same
transactional service contract but is not a persistent user store. Storage failures surface as
`STORAGE_ERROR` or `STORAGE_UNAVAILABLE`; document content is never logged.

## Important

This is a local TypeScript API, not an HTTP API for P0. The frontend imports it directly. Do not send raw text to a server to perform the scan or redaction.

## P1-B Scan & Digitize boundary

The browser-only OCR service is exported from `@/lib/ocr`. The main entry points are:

```ts
const validated = await validateScanFile(file);
const adapter = createOcrAdapter();
const result = await processScanFile(file, adapter, {
  language: 'en',
  signal,
  onProgress: (progress) => setProgress(progress),
});
await adapter.dispose();
```

`result.pages` contains page number, source (`selectable-text` or `ocr`), reconstructed editable text, OCR confidence and failure state. `composeDigitizedMarkdown` creates the Markdown content passed to the existing `createDocumentService().createDocument({ title, content, fileType: 'MD' })`. `composePrivacyText` is used for the in-memory handoff to `/privacy-scan`; it is not persisted or put in a URL. Only English is enabled until additional PaddleOCR browser models are verified.

## P1-C Privacy Intelligence boundary

`scanText(text)` remains the frozen P0-compatible call and returns the original email/phone shape. Advanced detection is opt-in:

```ts
import { redactText, scanText } from '@/lib/privacy-engine';

const scan = scanText(text, {
  includeAdvanced: true,
  customRules: [{ value: 'Project Falcon', category: 'CUSTOM_PHRASE' }],
});

const result = redactText({
  sourceText: scan.sourceText,
  findings: scan.findings,
  selectedFindingIds: selectedIds,
  replacementLabels: { EMAIL: '[EMAIL]', PAN: '[GOV_ID]' },
});
```

Advanced findings preserve UTF-16 offsets and add optional `confidence`, `reviewStatus`, `pageNumber` and detection method metadata. Supported categories are names, contextual addresses, PAN, context-validated Aadhaar candidates, passport candidates, bank account candidates, IFSC, UPI, passwords, API keys, JWT-like tokens, common credentials and custom keywords/phrases. All findings are heuristic and require review; low-confidence findings are not selected automatically by the UI.

The engine resolves overlaps deterministically, with email/phone taking precedence over broader contextual matches. `redactText` supports per-category replacement labels and returns an independent output-verification summary. The natural-language instruction control currently uses a deterministic local rules parser. WebLLM is not installed or advertised; no document text is sent to a model or remote service.

## P1-D Encrypted local vault boundary

The document service remains the application-facing API. `getDocumentService()` now uses a runtime
storage adapter that selects plaintext IndexedDB only before vault setup, a typed locked adapter
while a configured vault is locked, and an authenticated encrypted adapter after unlock. Document
callers continue to receive normal document objects in memory. When locked, document operations
throw `DocumentServiceError` with code `VAULT_LOCKED`.

The browser-local vault API is exported from `@/lib/vault`:

```ts
const setup = await vaultService.prepareVault(password, confirmation);
// Show setup.recoveryKey and require the user to save it.
await vaultService.completeVaultSetup(onProgress);
await vaultService.unlock(password);
await vaultService.changePassword(nextPassword, confirmation);
await vaultService.recoverWithKey(recoveryKey, nextPassword, confirmation);
const backup = await vaultService.exportBackup();
await vaultService.restoreBackup(file, { password, replaceExisting: true });
vaultService.lock();
```

P1-D uses a random 256-bit AES-256-GCM data key, a fresh 96-bit IV for every encrypted payload,
and AAD containing the vault/record type/schema binding. Passwords use PBKDF2-HMAC-SHA-256 with
a unique salt and 600,000 iterations. Recovery keys are independent random 256-bit values and
are never persisted in raw form. Encrypted IndexedDB records contain only authenticated envelopes;
titles, content, folder names, versions, trash records and user metadata are not plaintext search
indexes. `.dpriv` restore authenticates and validates the archive and requires explicit replacement
when local data already exists. No remote backup, account recovery or secure-deletion guarantee is
provided.

## P1-E Secure sharing boundary

Secure sharing is an opt-in cloud integration and does not replace local vault storage. The
frontend uses `createShare(document, options)` from `@/lib/sharing/client` only when the P1-D vault
is unlocked. The function snapshots the selected document, encrypts it locally with an independent
AES-256-GCM share key and submits only ciphertext to the server. Secret-link keys are returned in a
URL fragment; password mode sends only an encrypted key wrapper and PBKDF2 metadata.

The server routes under `/api/shares` enforce verified account identity, recipient allowlists,
permissions, expiry, revision conflicts and revocation before returning encrypted objects. The
recipient viewer decrypts locally. `Shared by Me`, `Shared with Me`, comments, encrypted revisions
and activity routes are available only with configured Supabase variables. If configuration is
missing, the UI reports that state and does not fabricate remote records. See
`docs/P1_E_SECURE_SHARING_REPORT.md` for the schema, threat model and manual verification steps.
