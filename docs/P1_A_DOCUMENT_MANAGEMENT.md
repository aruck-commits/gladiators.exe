# DPRIV P1-A — Document Management Core

## Status

Implemented as a reusable browser-local service. No frontend pages or visual design were changed.
The P0 privacy engine and P0 UI remain separate and unchanged.

## What works

- Creates documents with unique IDs, titles, content, file type, folder association and ISO
  timestamps.
- Allows empty document content while rejecting empty titles/folder names and oversized content.
- Uses IndexedDB (`dpriv-document-management`) by default. The state is stored in one atomic
  object-store transaction so a failed mutation is not committed.
- Supports document editing with optimistic `revision` checks. A stale revision returns a typed
  `CONFLICT` error and never overwrites newer content.
- Provides `createAutosave`, with a 700 ms default debounce, explicit `flush`/`cancel`, and
  conflict/error reporting through the returned Promise and optional callback.
- Creates immutable content/title snapshots on creation, edits and version restoration. Restoring
  an old snapshot creates a new version, preserving the prior history.
- Creates, renames, soft-deletes and restores folders.
- Moves active documents between active folders or to the root. Moving into a deleted folder is
  rejected.
- Soft-deletes/restores documents and lists active or trashed records.
- Permanently deletes only already-trashed documents/folders after an explicit caller confirmation;
  deleted folder references are detached from documents rather than leaving broken links.
- Searches titles case-insensitively and filters by TXT/MD, folder, created/updated date range and
  trash visibility.
- Imports TXT and Markdown through a browser `File`-compatible `.text()` source and exports TXT or
  Markdown as a typed text payload suitable for a local Blob download.
- Explicitly rejects PDF/DOCX import/export with `UNSUPPORTED_FILE_TYPE`; no conversion is faked
  because no reliable conversion dependency is installed.
- Exposes a memory storage adapter for tests and deterministic non-browser callers.

## Frontend integration examples

```ts
import { createDocumentService } from '@/lib/document-service';

const service = createDocumentService();
const created = await service.createDocument({ title: 'Untitled', content: '' });

const autosave = service.createAutosave(created.id, created.revision, {
  debounceMs: 700,
  onError: (error) => {
    // Show a safe conflict/storage message and ask the user to refresh.
    // Never display document content from an exception.
  },
});
autosave.schedule({ content: draftContent, title: draftTitle });

const result = await service.exportDocument(created.id, 'TXT');
const blob = new Blob([result.content], { type: result.mimeType });
// The owning UI may create a local object URL and download `result.filename`.
```

All updates must pass the record's latest `revision`. After a successful mutation, replace the
frontend's record with the returned record and use its new revision for the next call. For a
conflict, reload with `getDocument`/`listDocuments` and present an explicit user choice; do not
retry the old draft over the newer record.

## Deliberate boundaries

- There is no authentication, encryption, cloud sync, remote API or claim that IndexedDB is an
  encrypted vault.
- There is no OCR, AI, sharing or collaboration implementation.
- PDF and DOCX are not supported until a separately validated conversion library is selected and
  tested. The service fails closed instead of treating binary data as text.
- Folder deletion preserves document records and their historical folder ID. Restoring the folder
  restores the folder itself; restoring a document whose folder was deleted places that document at
  the root so it cannot remain attached to a deleted folder.

## Verification

The service has unit and integration coverage for creation, duplicate IDs, empty documents,
editing, autosave debounce/cancellation, storage rollback, optimistic conflicts, folders, moves,
trash/restore, search/date/file-type filters, versions, TXT/Markdown import/export and explicit
PDF/DOCX rejection. Existing P0 tests remain part of the same suite.
