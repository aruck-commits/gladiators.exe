export type DocumentServiceErrorCode =
  | "INVALID_INPUT"
  | "DOCUMENT_NOT_FOUND"
  | "FOLDER_NOT_FOUND"
  | "VERSION_NOT_FOUND"
  | "DUPLICATE_ID"
  | "CONFLICT"
  | "INVALID_FILE"
  | "UNSUPPORTED_FILE_TYPE"
  | "STORAGE_UNAVAILABLE"
  | "STORAGE_ERROR"
  | "VAULT_LOCKED"
  | "VAULT_NOT_CONFIGURED"
  | "VAULT_ERROR";

export class DocumentServiceError extends Error {
  readonly code: DocumentServiceErrorCode;

  constructor(code: DocumentServiceErrorCode, message: string) {
    super(message);
    this.name = "DocumentServiceError";
    this.code = code;
  }
}

export function isDocumentServiceError(
  error: unknown
): error is DocumentServiceError {
  return error instanceof DocumentServiceError;
}
