import { validateScanFile } from "./file-validation";
import { extractPdf } from "./pdf-extractor";
import { PaddleOcrAdapterImpl } from "./paddle-adapter";
import type { OcrPageResult, OcrRunOptions, OcrRunResult, PaddleOcrAdapter } from "./types";

export function createOcrAdapter(): PaddleOcrAdapter {
  return new PaddleOcrAdapterImpl();
}

export async function processImage(file: File, adapter: PaddleOcrAdapter, options: OcrRunOptions): Promise<OcrRunResult> {
  const result = await adapter.recognize(file, options);
  return { fileName: file.name, inputKind: "image", pages: [{ ...result, pageNumber: 1 }], warnings: result.status === "no-text" ? ["No text was detected in this image."] : [] };
}

export async function processScanFile(file: File, adapter: PaddleOcrAdapter, options: OcrRunOptions): Promise<OcrRunResult> {
  const validated = await validateScanFile(file);
  options.onProgress?.({ phase: "validating", message: "File validated locally." });
  return validated.kind === "pdf" ? extractPdf(file, adapter, options) : processImage(file, adapter, options);
}

export function composeDigitizedMarkdown(fileName: string, pages: OcrPageResult[]): string {
  const title = fileName.replace(/\.[^.]+$/, "").trim() || "Digitized document";
  return [`# ${title}`, ...pages.map((page) => `## Page ${page.pageNumber}\n\n${page.text.trim() || "[No text detected]"}`)].join("\n\n").trim() + "\n";
}

export function composePrivacyText(pages: OcrPageResult[]): string {
  return pages.map((page) => `Page ${page.pageNumber}\n${page.text.trim()}`).join("\n\n").trim();
}

export { validateScanFile } from "./file-validation";
export { OCR_LANGUAGES, OCR_FILE_LIMITS } from "./types";
export type { ValidatedScanFile } from "./file-validation";
export type { OcrPageResult, OcrProgress, OcrRunOptions, OcrRunResult, PaddleOcrAdapter } from "./types";
