export const SUPPORTED_DOCUMENT_FILE_TYPES = ["TXT", "MD"] as const;

export type DocumentFileType = (typeof SUPPORTED_DOCUMENT_FILE_TYPES)[number];
/** Formats the editor's export menu can produce, in addition to the native file types. */
export type ExportFormat = DocumentFileType | "HTML" | "JSON";
export type DocumentDateField = "createdAt" | "updatedAt";

export interface DocumentRecord {
  id: string;
  title: string;
  content: string;
  fileType: DocumentFileType;
  folderId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** Monotonically increasing optimistic-concurrency token. */
  revision: number;
  /** Monotonically increasing content/version snapshot number. */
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

export interface CreateDocumentInput {
  title: string;
  content?: string;
  fileType?: DocumentFileType;
  folderId?: string | null;
  id?: string;
}

export interface UpdateDocumentInput {
  title?: string;
  content?: string;
  fileType?: DocumentFileType;
}

export interface DocumentQuery {
  search?: string;
  fileType?: DocumentFileType;
  folderId?: string | null;
  includeDeleted?: boolean;
  dateField?: DocumentDateField;
  dateFrom?: string;
  dateTo?: string;
}

export interface FolderQuery {
  includeDeleted?: boolean;
}

export interface DocumentImportSource {
  name: string;
  type?: string;
  text: () => Promise<string>;
}

export interface ExportedDocument {
  filename: string;
  mimeType:
    | "text/plain;charset=utf-8"
    | "text/markdown;charset=utf-8"
    | "text/html;charset=utf-8"
    | "application/json;charset=utf-8";
  content: string;
}

export interface AutosaveOptions {
  debounceMs?: number;
  onError?: (error: unknown) => void;
}

export interface AutosaveController {
  schedule(update: UpdateDocumentInput): Promise<DocumentRecord>;
  flush(): Promise<DocumentRecord>;
  cancel(): void;
}

export interface DocumentServiceOptions {
  storage?: DocumentStorage;
  now?: () => Date;
  idFactory?: (prefix: string) => string;
  autosaveDelayMs?: number;
}

export interface MutableDocumentStorageState {
  documents: Map<string, DocumentRecord>;
  folders: Map<string, FolderRecord>;
  versions: Map<string, DocumentVersion>;
}

export interface DocumentStorage {
  /** The callback is synchronous so one IndexedDB transaction can cover it atomically. */
  transact<T>(operation: (state: MutableDocumentStorageState) => T): Promise<T>;
}
