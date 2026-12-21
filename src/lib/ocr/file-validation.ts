import { OCR_FILE_LIMITS, type OcrFileLimits, type OcrInputKind } from "./types";
import { OcrError } from "./ocr-errors";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);

export interface ValidatedScanFile {
  file: File;
  kind: OcrInputKind;
  extension: string;
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf(".");
  return index === -1 ? "" : name.slice(index + 1).toLowerCase();
}

async function readHeader(file: Blob, size = 12): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, size).arrayBuffer());
}

function hasBytes(header: Uint8Array, expected: number[]): boolean {
  return expected.every((value, index) => header[index] === value);
}

async function validateSignature(file: File, kind: OcrInputKind, extension: string): Promise<void> {
  const header = await readHeader(file);
  if (kind === "pdf" && new TextDecoder().decode(header.slice(0, 5)) !== "%PDF-") {
    throw new OcrError("INVALID_FILE", "The selected file is not a valid PDF signature.");
  }
  if (kind === "image") {
    const valid = (extension === "png" && hasBytes(header, [0x89, 0x50, 0x4e, 0x47])) ||
      ((extension === "jpg" || extension === "jpeg") && hasBytes(header, [0xff, 0xd8, 0xff])) ||
      (extension === "webp" && new TextDecoder().decode(header.slice(0, 4)) === "RIFF" && new TextDecoder().decode(header.slice(8, 12)) === "WEBP");
    if (!valid) throw new OcrError("INVALID_FILE", "The image signature does not match its file extension.");
  }
}

export async function validateScanFile(file: File, limits: OcrFileLimits = OCR_FILE_LIMITS): Promise<ValidatedScanFile> {
  if (!file || typeof file.name !== "string" || typeof file.size !== "number" || file.size <= 0) {
    throw new OcrError("INVALID_FILE", "Choose a non-empty image or PDF file.");
  }
  const extension = extensionOf(file.name);
  const isPdf = extension === "pdf" && (file.type === "application/pdf" || file.type === "");
  const isImage = IMAGE_EXTENSIONS.has(extension) && (IMAGE_TYPES.has(file.type) || file.type === "");
  if (!isPdf && !isImage) throw new OcrError("UNSUPPORTED_FILE_TYPE", "Only PNG, JPEG, WEBP and PDF files are supported.");
  const kind: OcrInputKind = isPdf ? "pdf" : "image";
  const maxBytes = kind === "pdf" ? limits.maxPdfBytes : limits.maxImageBytes;
  if (file.size > maxBytes) throw new OcrError("FILE_TOO_LARGE", `${kind === "pdf" ? "PDFs" : "Images"} must be smaller than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  await validateSignature(file, kind, extension);
  return { file, kind, extension };
}

export function formatLimit(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}
