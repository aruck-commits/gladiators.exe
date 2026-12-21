import { DocumentServiceError } from "./errors";
import { createIndexedDbDocumentStorage } from "./storage";
import type {
  AutosaveController,
  AutosaveOptions,
  CreateDocumentInput,
  DocumentFileType,
  DocumentImportSource,
  DocumentQuery,
  DocumentRecord,
  DocumentServiceOptions,
  DocumentStorage,
  DocumentVersion,
  ExportFormat,
  ExportedDocument,
  FolderQuery,
  FolderRecord,
  UpdateDocumentInput,
} from "./types";
import { SUPPORTED_DOCUMENT_FILE_TYPES } from "./types";

const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 10_000_000;
const DEFAULT_AUTOSAVE_DELAY_MS = 700;
const SUPPORTED_MIME_TYPES = new Set([
  "",
  "text/plain",
  "text/markdown",
  "text/x-markdown",
  "application/octet-stream",
]);

function copyDocument(document: DocumentRecord): DocumentRecord {
  return { ...document };
}

function copyFolder(folder: FolderRecord): FolderRecord {
  return { ...folder };
}

function copyVersion(version: DocumentVersion): DocumentVersion {
  return { ...version };
}

function assertString(value: unknown, message: string): asserts value is string {
  if (typeof value !== "string") {
    throw new DocumentServiceError("INVALID_INPUT", message);
  }
}

function validateTitle(title: string): string {
  const normalized = title.trim();
  if (!normalized) {
    throw new DocumentServiceError("INVALID_INPUT", "Document titles cannot be empty.");
  }
  if (normalized.length > MAX_TITLE_LENGTH) {
    throw new DocumentServiceError("INVALID_INPUT", "Document titles are too long.");
  }
  return normalized;
}

function validateFolderName(name: string): string {
  const normalized = name.trim();
  if (!normalized) {
    throw new DocumentServiceError("INVALID_INPUT", "Folder names cannot be empty.");
  }
  if (normalized.length > MAX_TITLE_LENGTH) {
    throw new DocumentServiceError("INVALID_INPUT", "Folder names are too long.");
  }
  return normalized;
}

function validateContent(content: string): string {
  if (content.length > MAX_CONTENT_LENGTH) {
    throw new DocumentServiceError("INVALID_INPUT", "Document content is too large.");
  }
  return content;
}

function validateFileType(fileType: unknown): DocumentFileType {
  if (SUPPORTED_DOCUMENT_FILE_TYPES.includes(fileType as DocumentFileType)) {
    return fileType as DocumentFileType;
  }
  throw new DocumentServiceError("INVALID_INPUT", "Only TXT and Markdown documents are supported.");
}

function validateExpectedRevision(expectedRevision: number): void {
  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
    throw new DocumentServiceError("INVALID_INPUT", "A valid document revision is required.");
  }
}

function isoNow(now: () => Date): string {
  const date = now();
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new DocumentServiceError("INVALID_INPUT", "The document clock returned an invalid date.");
  }
  return date.toISOString();
}

function validateDate(value: string | undefined, label: string): number | undefined {
  if (value === undefined) return undefined;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) {
    throw new DocumentServiceError("INVALID_INPUT", `${label} must be a valid date.`);
  }
  return timestamp;
}

function extensionOf(name: string): string {
  const lastDot = name.lastIndexOf(".");
  return lastDot === -1 ? "" : name.slice(lastDot + 1).toLowerCase();
}

function fileTypeFromName(name: string): DocumentFileType {
  const extension = extensionOf(name);
  if (extension === "txt") return "TXT";
  if (extension === "md" || extension === "markdown") return "MD";
  if (extension === "pdf" || extension === "docx") {
    throw new DocumentServiceError(
      "UNSUPPORTED_FILE_TYPE",
      `.${extension.toUpperCase()} import is not supported by the installed libraries.`
    );
  }
  throw new DocumentServiceError(
    "UNSUPPORTED_FILE_TYPE",
    "Only TXT and Markdown files can be imported."
  );
}

function titleFromName(name: string): string {
  const withoutExtension = name.replace(/\.(txt|md|markdown)$/i, "");
  return validateTitle(withoutExtension || "Untitled document");
}

function safeFilename(title: string): string {
  const normalized = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim();
  return normalized || "document";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Minimal, honest rendering for HTML export: headings, list items and
 * paragraphs only. Content is always escaped text — never injected as HTML.
 */
function renderExportBodyHtml(content: string): string {
  const out: string[] = [];
  let listOpen = false;
  const closeList = () => {
    if (listOpen) {
      out.push("        </ul>");
      listOpen = false;
    }
  };
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith("### ")) {
      closeList();
      out.push(`        <h3>${escapeHtml(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      closeList();
      out.push(`        <h2>${escapeHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      closeList();
      out.push(`        <h1>${escapeHtml(line.slice(2))}</h1>`);
    } else if (line.startsWith("- ")) {
      if (!listOpen) {
        out.push("        <ul>");
        listOpen = true;
      }
      out.push(`          <li>${escapeHtml(line.slice(2))}</li>`);
    } else {
      closeList();
      out.push(`        <p>${escapeHtml(line)}</p>`);
    }
  }
  closeList();
  return out.join("\n");
}

/** Standalone dark-styled HTML page; no external resources, scripts or fonts. */
function buildHtmlExport(document: DocumentRecord, exportedAt: string): string {
  const title = escapeHtml(document.title);
  const body = renderExportBodyHtml(document.content);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body{margin:0;background:#111;color:#f2efe8;font:15px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.sheet{max-width:760px;margin:0 auto;padding:48px 20px 64px}
.meta{margin:0 0 24px;padding-bottom:14px;border-bottom:1px solid #2e2e2e;font-size:12px;color:#918c82}
h1,h2,h3{color:#fff;line-height:1.25;margin:1.4em 0 .4em}
h1{font-size:1.55em}h2{font-size:1.3em}h3{font-size:1.12em}
p,li{margin:.45em 0}
ul{margin:.45em 0;padding-left:1.4em}
.foot{margin-top:36px;padding-top:14px;border-top:1px solid #2e2e2e;font-size:11.5px;color:#918c82}
</style>
</head>
<body>
<div class="sheet">
<p class="meta">Exported from DPRIV &middot; ${escapeHtml(exportedAt)} &middot; ${escapeHtml(document.fileType)} document</p>
${body}
<p class="foot">Processed and exported entirely in your browser — no server received this content.</p>
</div>
</body>
</html>
`;
}

/** Machine-readable record export with the full document payload. */
function buildJsonExport(document: DocumentRecord, exportedAt: string): string {
  return `${JSON.stringify(
    {
      format: "dpriv-document-export",
      exportedAt,
      document: {
        id: document.id,
        title: document.title,
        fileType: document.fileType,
        content: document.content,
        createdAt: document.createdAt,
        updatedAt: document.updatedAt,
        version: document.version,
        revision: document.revision,
      },
    },
    null,
    2
  )}\n`;
}

function nextId(
  prefix: string,
  idFactory: (prefix: string) => string,
  exists: (id: string) => boolean,
  requested?: string
): string {
  if (requested !== undefined) {
    if (!requested.trim()) {
      throw new DocumentServiceError("INVALID_INPUT", "IDs cannot be empty.");
    }
    if (exists(requested)) {
      throw new DocumentServiceError("DUPLICATE_ID", `The ${prefix} ID already exists.`);
    }
    return requested;
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const id = idFactory(prefix);
    if (id && !exists(id)) return id;
  }
  throw new DocumentServiceError("DUPLICATE_ID", `Could not allocate a unique ${prefix} ID.`);
}

function conflict(message: string): never {
  throw new DocumentServiceError("CONFLICT", message);
}

export class DocumentService {
  private readonly storage: DocumentStorage;
  private readonly now: () => Date;
  private readonly idFactory: (prefix: string) => string;
  private readonly autosaveDelayMs: number;

  constructor(options: DocumentServiceOptions = {}) {
    this.storage = options.storage ?? createIndexedDbDocumentStorage();
    this.now = options.now ?? (() => new Date());
    this.idFactory =
      options.idFactory ??
      ((prefix) => {
        const randomId = globalThis.crypto?.randomUUID?.();
        return `${prefix}_${randomId ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
      });
    this.autosaveDelayMs = Math.max(
      0,
      options.autosaveDelayMs ?? DEFAULT_AUTOSAVE_DELAY_MS
    );
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentRecord> {
    assertString(input?.title, "Document titles are required.");
    const title = validateTitle(input.title);
    if (input.content !== undefined) assertString(input.content, "Document content must be text.");
    const content = validateContent(input.content ?? "");
    const fileType = validateFileType(input.fileType ?? "TXT");
    const createdAt = isoNow(this.now);

    return this.transact((state) => {
      if (input.folderId !== undefined && input.folderId !== null) {
        const folder = state.folders.get(input.folderId);
        if (!folder || folder.deletedAt) {
          throw new DocumentServiceError("FOLDER_NOT_FOUND", "The target folder does not exist.");
        }
      }
      const id = nextId("document", this.idFactory, (value) => state.documents.has(value), input.id);
      const document: DocumentRecord = {
        id,
        title,
        content,
        fileType,
        folderId: input.folderId ?? null,
        createdAt,
        updatedAt: createdAt,
        deletedAt: null,
        revision: 1,
        version: 1,
      };
      state.documents.set(id, document);
      const versionId = nextId("version", this.idFactory, (value) => state.versions.has(value));
      state.versions.set(versionId, {
        id: versionId,
        documentId: id,
        version: 1,
        title,
        content,
        fileType,
        createdAt,
      });
      return copyDocument(document);
    });
  }

  async getDocument(id: string): Promise<DocumentRecord | null> {
    return this.transact((state) => {
      const document = state.documents.get(id);
      return document ? copyDocument(document) : null;
    });
  }

  async listDocuments(query: DocumentQuery = {}): Promise<DocumentRecord[]> {
    const dateFrom = validateDate(query.dateFrom, "dateFrom");
    const dateTo = validateDate(query.dateTo, "dateTo");
    if (dateFrom !== undefined && dateTo !== undefined && dateFrom > dateTo) {
      throw new DocumentServiceError("INVALID_INPUT", "dateFrom cannot be after dateTo.");
    }
    const search = query.search?.trim().toLocaleLowerCase();
    const dateField = query.dateField ?? "updatedAt";

    return this.transact((state) =>
      [...state.documents.values()]
        .filter((document) => query.includeDeleted || !document.deletedAt)
        .filter((document) => query.fileType === undefined || document.fileType === query.fileType)
        .filter((document) => query.folderId === undefined || document.folderId === query.folderId)
        .filter((document) => !search || document.title.toLocaleLowerCase().includes(search))
        .filter((document) => {
          const timestamp = Date.parse(document[dateField]);
          return (
            (dateFrom === undefined || timestamp >= dateFrom) &&
            (dateTo === undefined || timestamp <= dateTo)
          );
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
        .map(copyDocument)
    );
  }

  async updateDocument(
    id: string,
    expectedRevision: number,
    update: UpdateDocumentInput
  ): Promise<DocumentRecord> {
    validateExpectedRevision(expectedRevision);
    if (update.title === undefined && update.content === undefined && update.fileType === undefined) {
      throw new DocumentServiceError("INVALID_INPUT", "At least one document field must change.");
    }
    const updatedAt = isoNow(this.now);

    return this.transact((state) => {
      const current = state.documents.get(id);
      if (!current) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
      if (current.deletedAt) throw new DocumentServiceError("INVALID_INPUT", "Deleted documents cannot be edited.");
      if (current.revision !== expectedRevision) conflict("The document changed elsewhere; refresh before saving.");

      if (update.content !== undefined) assertString(update.content, "Document content must be text.");
      const title = update.title === undefined ? current.title : validateTitle(update.title);
      const content = update.content === undefined ? current.content : validateContent(update.content);
      const fileType = update.fileType === undefined ? current.fileType : validateFileType(update.fileType);
      const contentChanged = title !== current.title || content !== current.content || fileType !== current.fileType;
      if (!contentChanged) return copyDocument(current);

      const next: DocumentRecord = {
        ...current,
        title,
        content,
        fileType,
        updatedAt,
        revision: current.revision + 1,
        version: current.version + 1,
      };
      const versionId = nextId("version", this.idFactory, (value) => state.versions.has(value));
      state.documents.set(id, next);
      state.versions.set(versionId, {
        id: versionId,
        documentId: id,
        version: next.version,
        title,
        content,
        fileType,
        createdAt: updatedAt,
      });
      return copyDocument(next);
    });
  }

  async deleteDocument(id: string, expectedRevision: number): Promise<DocumentRecord> {
    return this.setDocumentDeleted(id, expectedRevision, true);
  }

  async restoreDocument(id: string, expectedRevision: number): Promise<DocumentRecord> {
    return this.setDocumentDeleted(id, expectedRevision, false);
  }

  async permanentlyDeleteDocument(id: string): Promise<void> {
    await this.transact((state) => {
      const document = state.documents.get(id);
      if (!document) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
      if (!document.deletedAt) {
        throw new DocumentServiceError("INVALID_INPUT", "Only trashed documents can be permanently deleted.");
      }
      state.documents.delete(id);
      for (const [versionId, version] of state.versions) {
        if (version.documentId === id) state.versions.delete(versionId);
      }
    });
  }

  private async setDocumentDeleted(
    id: string,
    expectedRevision: number,
    deleted: boolean
  ): Promise<DocumentRecord> {
    validateExpectedRevision(expectedRevision);
    const updatedAt = isoNow(this.now);
    return this.transact((state) => {
      const current = state.documents.get(id);
      if (!current) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
      if (current.revision !== expectedRevision) conflict("The document changed elsewhere; refresh before changing trash state.");
      if (deleted && current.deletedAt) return copyDocument(current);
      if (!deleted && !current.deletedAt) return copyDocument(current);
      const folder = current.folderId ? state.folders.get(current.folderId) : null;
      const next = {
        ...current,
        deletedAt: deleted ? updatedAt : null,
        folderId: !deleted && folder?.deletedAt ? null : current.folderId,
        updatedAt,
        revision: current.revision + 1,
      };
      state.documents.set(id, next);
      return copyDocument(next);
    });
  }

  async createFolder(name: string, id?: string): Promise<FolderRecord> {
    const normalizedName = validateFolderName(name);
    const createdAt = isoNow(this.now);
    return this.transact((state) => {
      const folderId = nextId("folder", this.idFactory, (value) => state.folders.has(value), id);
      const folder: FolderRecord = {
        id: folderId,
        name: normalizedName,
        createdAt,
        updatedAt: createdAt,
        deletedAt: null,
        revision: 1,
      };
      state.folders.set(folderId, folder);
      return copyFolder(folder);
    });
  }

  async listFolders(query: FolderQuery = {}): Promise<FolderRecord[]> {
    return this.transact((state) =>
      [...state.folders.values()]
        .filter((folder) => query.includeDeleted || !folder.deletedAt)
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
        .map(copyFolder)
    );
  }

  async renameFolder(id: string, name: string, expectedRevision: number): Promise<FolderRecord> {
    validateExpectedRevision(expectedRevision);
    const normalizedName = validateFolderName(name);
    const updatedAt = isoNow(this.now);
    return this.transact((state) => {
      const current = state.folders.get(id);
      if (!current) throw new DocumentServiceError("FOLDER_NOT_FOUND", "Folder not found.");
      if (current.deletedAt) throw new DocumentServiceError("INVALID_INPUT", "Deleted folders cannot be renamed.");
      if (current.revision !== expectedRevision) conflict("The folder changed elsewhere; refresh before renaming.");
      const next = { ...current, name: normalizedName, updatedAt, revision: current.revision + 1 };
      state.folders.set(id, next);
      return copyFolder(next);
    });
  }

  async deleteFolder(id: string, expectedRevision: number): Promise<FolderRecord> {
    return this.setFolderDeleted(id, expectedRevision, true);
  }

  async restoreFolder(id: string, expectedRevision: number): Promise<FolderRecord> {
    return this.setFolderDeleted(id, expectedRevision, false);
  }

  async permanentlyDeleteFolder(id: string): Promise<void> {
    await this.transact((state) => {
      const folder = state.folders.get(id);
      if (!folder) throw new DocumentServiceError("FOLDER_NOT_FOUND", "Folder not found.");
      if (!folder.deletedAt) {
        throw new DocumentServiceError("INVALID_INPUT", "Only trashed folders can be permanently deleted.");
      }
      state.folders.delete(id);
      for (const document of state.documents.values()) {
        if (document.folderId === id) {
          state.documents.set(document.id, { ...document, folderId: null });
        }
      }
    });
  }

  private async setFolderDeleted(
    id: string,
    expectedRevision: number,
    deleted: boolean
  ): Promise<FolderRecord> {
    validateExpectedRevision(expectedRevision);
    const updatedAt = isoNow(this.now);
    return this.transact((state) => {
      const current = state.folders.get(id);
      if (!current) throw new DocumentServiceError("FOLDER_NOT_FOUND", "Folder not found.");
      if (current.revision !== expectedRevision) conflict("The folder changed elsewhere; refresh before changing trash state.");
      if (deleted && current.deletedAt) return copyFolder(current);
      if (!deleted && !current.deletedAt) return copyFolder(current);
      const next = { ...current, deletedAt: deleted ? updatedAt : null, updatedAt, revision: current.revision + 1 };
      state.folders.set(id, next);
      return copyFolder(next);
    });
  }

  async moveDocument(
    id: string,
    folderId: string | null,
    expectedRevision: number
  ): Promise<DocumentRecord> {
    validateExpectedRevision(expectedRevision);
    const updatedAt = isoNow(this.now);
    return this.transact((state) => {
      const current = state.documents.get(id);
      if (!current) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
      if (current.deletedAt) throw new DocumentServiceError("INVALID_INPUT", "Deleted documents cannot be moved.");
      if (current.revision !== expectedRevision) conflict("The document changed elsewhere; refresh before moving.");
      if (folderId !== null) {
        const folder = state.folders.get(folderId);
        if (!folder || folder.deletedAt) throw new DocumentServiceError("FOLDER_NOT_FOUND", "The target folder does not exist.");
      }
      if (current.folderId === folderId) return copyDocument(current);
      const next = { ...current, folderId, updatedAt, revision: current.revision + 1 };
      state.documents.set(id, next);
      return copyDocument(next);
    });
  }

  async listVersions(documentId: string): Promise<DocumentVersion[]> {
    return this.transact((state) => {
      if (!state.documents.has(documentId)) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
      return [...state.versions.values()]
        .filter((version) => version.documentId === documentId)
        .sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt))
        .map(copyVersion);
    });
  }

  async restoreDocumentVersion(
    documentId: string,
    versionId: string,
    expectedRevision: number
  ): Promise<DocumentRecord> {
    validateExpectedRevision(expectedRevision);
    const updatedAt = isoNow(this.now);
    return this.transact((state) => {
      const current = state.documents.get(documentId);
      if (!current) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
      if (current.deletedAt) throw new DocumentServiceError("INVALID_INPUT", "Deleted documents cannot restore a version.");
      if (current.revision !== expectedRevision) conflict("The document changed elsewhere; refresh before restoring a version.");
      const version = state.versions.get(versionId);
      if (!version || version.documentId !== documentId) throw new DocumentServiceError("VERSION_NOT_FOUND", "Document version not found.");
      const next: DocumentRecord = {
        ...current,
        title: version.title,
        content: version.content,
        fileType: version.fileType,
        updatedAt,
        revision: current.revision + 1,
        version: current.version + 1,
      };
      const newVersionId = nextId("version", this.idFactory, (value) => state.versions.has(value));
      state.documents.set(documentId, next);
      state.versions.set(newVersionId, {
        id: newVersionId,
        documentId,
        version: next.version,
        title: next.title,
        content: next.content,
        fileType: next.fileType,
        createdAt: updatedAt,
      });
      return copyDocument(next);
    });
  }

  async importDocument(source: DocumentImportSource, options?: { title?: string; folderId?: string | null }): Promise<DocumentRecord> {
    if (!source || typeof source.name !== "string" || typeof source.text !== "function") {
      throw new DocumentServiceError("INVALID_FILE", "The selected file is invalid.");
    }
    const fileType = fileTypeFromName(source.name);
    if (!SUPPORTED_MIME_TYPES.has(source.type?.toLowerCase() ?? "")) {
      throw new DocumentServiceError("INVALID_FILE", "The selected file is not a supported text file.");
    }
    let content: string;
    try {
      content = await source.text();
    } catch {
      throw new DocumentServiceError("INVALID_FILE", "The selected file could not be read.");
    }
    if (typeof content !== "string") throw new DocumentServiceError("INVALID_FILE", "The selected file did not contain text.");
    return this.createDocument({
      title: options?.title ?? titleFromName(source.name),
      content,
      fileType,
      folderId: options?.folderId,
    });
  }

  async exportDocument(
    id: string,
    format?: ExportFormat | "PDF" | "DOCX"
  ): Promise<ExportedDocument> {
    const document = await this.getDocument(id);
    if (!document) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
    const selectedFormat = format ?? document.fileType;
    if (selectedFormat === "PDF" || selectedFormat === "DOCX") {
      throw new DocumentServiceError("UNSUPPORTED_FILE_TYPE", `${selectedFormat} export is not supported by the installed libraries.`);
    }
    const safeTitle = safeFilename(document.title);
    if (selectedFormat === "HTML") {
      return {
        filename: `${safeTitle}.html`,
        mimeType: "text/html;charset=utf-8",
        content: buildHtmlExport(document, isoNow(this.now)),
      };
    }
    if (selectedFormat === "JSON") {
      return {
        filename: `${safeTitle}.json`,
        mimeType: "application/json;charset=utf-8",
        content: buildJsonExport(document, isoNow(this.now)),
      };
    }
    const extension = selectedFormat === "MD" ? "md" : "txt";
    return {
      filename: `${safeTitle}.${extension}`,
      mimeType: selectedFormat === "MD" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8",
      content: document.content,
    };
  }

  createAutosave(documentId: string, expectedRevision: number, options: AutosaveOptions = {}): AutosaveController {
    validateExpectedRevision(expectedRevision);
    const delay = Math.max(0, options.debounceMs ?? this.autosaveDelayMs);
    let revision = expectedRevision;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let queued: UpdateDocumentInput | null = null;
    let waiters: Array<{ resolve: (document: DocumentRecord) => void; reject: (error: unknown) => void }> = [];
    let active: Promise<DocumentRecord> | null = null;

    const run = async (): Promise<DocumentRecord> => {
      if (!queued) {
        const current = await this.getDocument(documentId);
        if (!current) throw new DocumentServiceError("DOCUMENT_NOT_FOUND", "Document not found.");
        return current;
      }
      const update = queued;
      queued = null;
      const currentWaiters = waiters;
      waiters = [];
      try {
        const saved = await this.updateDocument(documentId, revision, update);
        revision = saved.revision;
        currentWaiters.forEach(({ resolve }) => resolve(saved));
        return saved;
      } catch (error) {
        currentWaiters.forEach(({ reject }) => reject(error));
        options.onError?.(error);
        throw error;
      }
    };

    const flushQueued = (): Promise<DocumentRecord> => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      if (active) return active;
      active = run().finally(() => {
        active = null;
      });
      return active;
    };

    const schedule = (update: UpdateDocumentInput): Promise<DocumentRecord> => {
      queued = { ...update };
      const promise = new Promise<DocumentRecord>((resolve, reject) => waiters.push({ resolve, reject }));
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void flushQueued();
      }, delay);
      return promise;
    };

    return {
      schedule,
      flush: flushQueued,
      cancel: () => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
        queued = null;
        const error = new DocumentServiceError("INVALID_INPUT", "Autosave was cancelled.");
        waiters.forEach(({ reject }) => reject(error));
        waiters = [];
      },
    };
  }

  private async transact<T>(operation: Parameters<DocumentStorage["transact"]>[0] & ((state: Parameters<DocumentStorage["transact"]>[0] extends (state: infer S) => unknown ? S : never) => T)): Promise<T> {
    try {
      return await this.storage.transact(operation);
    } catch (error) {
      if (error instanceof DocumentServiceError) throw error;
      throw new DocumentServiceError("STORAGE_ERROR", "The local document store could not complete the operation.");
    }
  }
}

export function createDocumentService(options: DocumentServiceOptions = {}): DocumentService {
  return new DocumentService(options);
}
