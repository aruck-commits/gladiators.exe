export type OcrErrorCode =
  | "INVALID_FILE"
  | "UNSUPPORTED_FILE_TYPE"
  | "FILE_TOO_LARGE"
  | "PAGE_LIMIT"
  | "UNSUPPORTED_LANGUAGE"
  | "ENGINE_UNAVAILABLE"
  | "PDF_INVALID"
  | "OCR_FAILED"
  | "CANCELLED";

export class OcrError extends Error {
  readonly code: OcrErrorCode;
  readonly pageNumber?: number;

  constructor(code: OcrErrorCode, message: string, pageNumber?: number) {
    super(message);
    this.name = "OcrError";
    this.code = code;
    this.pageNumber = pageNumber;
  }
}

export function isOcrError(error: unknown): error is OcrError {
  return error instanceof OcrError;
}
