export { DocumentService, createDocumentService } from "./service";
export {
  createIndexedDbDocumentStorage,
  createMemoryDocumentStorage,
} from "./storage";
export { DocumentServiceError, isDocumentServiceError } from "./errors";
export type {
  AutosaveController,
  AutosaveOptions,
  CreateDocumentInput,
  DocumentDateField,
  DocumentFileType,
  DocumentImportSource,
  DocumentQuery,
  DocumentRecord,
  DocumentServiceOptions,
  DocumentStorage,
  DocumentVersion,
  ExportedDocument,
  ExportFormat,
  FolderQuery,
  FolderRecord,
  MutableDocumentStorageState,
  UpdateDocumentInput,
} from "./types";
export type { DocumentServiceErrorCode } from "./errors";
