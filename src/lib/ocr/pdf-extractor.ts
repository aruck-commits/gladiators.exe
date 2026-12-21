import { createPageResult } from "./text-reconstruction";
import { OcrError } from "./ocr-errors";
import type { OcrPageResult, OcrRunOptions, OcrRunResult, PaddleOcrAdapter } from "./types";
import { OCR_FILE_LIMITS } from "./types";

const SELECTABLE_TEXT_MINIMUM = 24;

function checkCancelled(options: OcrRunOptions): void {
  if (options.signal?.aborted) throw new OcrError("CANCELLED", "OCR processing was cancelled.");
}

function pageTextResult(pageNumber: number, width: number, height: number, items: Array<{ str?: string; transform?: number[]; width?: number; height?: number }>): OcrPageResult {
  const lines = items.filter((item) => item.str?.trim()).map((item) => {
    const transform = item.transform ?? [1, 0, 0, 1, 0, 0];
    const x = transform[4] ?? 0;
    const y = -(transform[5] ?? 0);
    const itemHeight = Math.max(8, Math.abs(transform[3] ?? item.height ?? 12));
    return { text: item.str ?? "", confidence: 1, polygon: [{ x, y }, { x: x + (item.width ?? 0), y }, { x: x + (item.width ?? 0), y: y + itemHeight }, { x, y: y + itemHeight }] };
  });
  return createPageResult({ pageNumber, width, height, source: "selectable-text", lines });
}

async function loadPdf(file: File) {
  if (typeof window === "undefined") throw new OcrError("PDF_INVALID", "PDF processing is only available in the browser.");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  try {
    return await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch (error) {
    throw new OcrError("PDF_INVALID", error instanceof Error ? `The PDF could not be opened: ${error.message}` : "The PDF could not be opened.");
  }
}

export async function extractPdfPage(file: File, pageNumber: number, adapter: PaddleOcrAdapter, options: OcrRunOptions): Promise<OcrPageResult> {
  const pdf = await loadPdf(file);
  try {
    if (pageNumber < 1 || pageNumber > pdf.numPages) throw new OcrError("PDF_INVALID", "That PDF page does not exist.", pageNumber);
    checkCancelled(options);
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const selectable = pageTextResult(pageNumber, viewport.width, viewport.height, textContent.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>);
    if (selectable.text.trim().length >= SELECTABLE_TEXT_MINIMUM) return selectable;

    const scale = 1.5;
    const renderViewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(renderViewport.width);
    canvas.height = Math.ceil(renderViewport.height);
    const context = canvas.getContext("2d");
    if (!context) throw new OcrError("OCR_FAILED", "This browser could not create a PDF rendering surface.", pageNumber);
    await page.render({ canvas, canvasContext: context, viewport: renderViewport }).promise;
    const previewUrl = canvas.toDataURL("image/jpeg", 0.72);
    const result = await adapter.recognize(canvas, options);
    canvas.width = 0;
    canvas.height = 0;
    return { ...result, pageNumber, width: renderViewport.width, height: renderViewport.height, previewUrl };
  } catch (error) {
    if (error instanceof OcrError) throw error;
    throw new OcrError("OCR_FAILED", error instanceof Error ? error.message : "This PDF page could not be processed.", pageNumber);
  } finally {
    await pdf.cleanup().catch(() => undefined);
  }
}

export async function retryPdfPage(file: File, pageNumber: number, adapter: PaddleOcrAdapter, options: OcrRunOptions): Promise<OcrPageResult> {
  return extractPdfPage(file, pageNumber, adapter, options);
}

export async function extractPdf(file: File, adapter: PaddleOcrAdapter, options: OcrRunOptions): Promise<OcrRunResult> {
  const pdf = await loadPdf(file);
  const pages: OcrPageResult[] = [];
  const warnings: string[] = [];
  try {
    if (pdf.numPages > OCR_FILE_LIMITS.maxPdfPages) throw new OcrError("PAGE_LIMIT", `PDFs are limited to ${OCR_FILE_LIMITS.maxPdfPages} pages.`);
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      checkCancelled(options);
      options.onProgress?.({ phase: "processing-page", current: pageNumber, total: pdf.numPages, message: `Processing page ${pageNumber} of ${pdf.numPages}…` });
      try {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        const selectable = pageTextResult(pageNumber, viewport.width, viewport.height, textContent.items as Array<{ str?: string; transform?: number[]; width?: number; height?: number }>);
        if (selectable.text.trim().length >= SELECTABLE_TEXT_MINIMUM) {
          pages.push(selectable);
          continue;
        }
        const scale = 1.5;
        const renderViewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(renderViewport.width);
        canvas.height = Math.ceil(renderViewport.height);
        const context = canvas.getContext("2d");
        if (!context) throw new OcrError("OCR_FAILED", "This browser could not create a PDF rendering surface.", pageNumber);
        await page.render({ canvas, canvasContext: context, viewport: renderViewport }).promise;
        const previewUrl = canvas.toDataURL("image/jpeg", 0.72);
        const result = await adapter.recognize(canvas, options);
        canvas.width = 0;
        canvas.height = 0;
        pages.push({ ...result, pageNumber, width: renderViewport.width, height: renderViewport.height, previewUrl });
      } catch (error) {
        if (error instanceof OcrError && error.code === "CANCELLED") throw error;
        const message = error instanceof Error ? error.message : "Page processing failed.";
        pages.push({ pageNumber, width: 0, height: 0, source: "ocr", text: "", lines: [], averageConfidence: 0, lowConfidence: true, status: "failed", error: message });
        warnings.push(`Page ${pageNumber} could not be fully processed.`);
      }
    }
    options.onProgress?.({ phase: "complete", current: pages.length, total: pdf.numPages, message: "Document processing complete." });
    return { fileName: file.name, inputKind: "pdf", pages, warnings };
  } finally {
    await pdf.cleanup().catch(() => undefined);
  }
}
