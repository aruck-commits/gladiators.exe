/**
 * pdf.js loading for the redaction workspace, mirroring the OCR loader's
 * worker setup and guardrails (≤ 25 MB / 30 pages, reused from OCR_FILE_LIMITS).
 */

import { OCR_FILE_LIMITS } from "@/lib/ocr";
import { renderPageThumbnail } from "./canvas-io";
import {
  collectPaintedImageObjects,
  extractImageRegions,
  toViewportRect,
} from "./regions";
import { PDFJS_IMAGE_OP_CODES } from "./pdfjs-ops";
import { repairPdfBytes } from "./xref-repair";
import {
  RedactPdfError,
  type OpenRedactPdfOptions,
  type RasterizablePdf,
  type RedactPdfDocument,
  type RedactPdfPageInfo,
  type RedactionRegion,
} from "./types";

/** Render density for export rasterization. */
export const PDF_RENDER_DPI = 150;
/** Device pixels per PDF point at 150 DPI. */
export const PDF_RENDER_SCALE = PDF_RENDER_DPI / 72;

export function checkPdfFileBasics(file: { name: string; size: number }): void {
  if (
    !file ||
    typeof file.name !== "string" ||
    typeof file.size !== "number" ||
    !Number.isFinite(file.size) ||
    file.size <= 0
  ) {
    throw new RedactPdfError("INVALID_FILE", "Choose a non-empty PDF file.");
  }
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    throw new RedactPdfError("INVALID_FILE", "Only PDF files (.pdf) can be redacted on this page.");
  }
  if (file.size > OCR_FILE_LIMITS.maxPdfBytes) {
    throw new RedactPdfError(
      "FILE_TOO_LARGE",
      `PDFs must be smaller than ${Math.round(OCR_FILE_LIMITS.maxPdfBytes / (1024 * 1024))} MB for local processing.`
    );
  }
}

async function checkPdfHeader(file: Blob): Promise<void> {
  const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const signature = new TextDecoder().decode(header);
  if (!signature.startsWith("%PDF-")) {
    throw new RedactPdfError("PDF_INVALID", "This file does not have a valid PDF signature.");
  }
}

async function loadPdfFromBytes(bytes: Uint8Array, fileName: string): Promise<RasterizablePdf> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new RedactPdfError("NOT_IN_BROWSER", "PDF redaction runs entirely in the browser.");
  }
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();
  try {
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    return doc as unknown as RasterizablePdf;
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "";
    if (errorName === "PasswordException") {
      throw new RedactPdfError(
        "PDF_PASSWORD",
        "This PDF is password-protected. Remove the password before redacting it here."
      );
    }
    throw new RedactPdfError(
      "PDF_INVALID",
      `"${fileName}" could not be opened: ${error instanceof Error ? error.message : "unknown error"}`
    );
  }
}

/** Names of image XObjects painted on a page, plus whether inline images exist. */


/**
 * Open a PDF locally: validate, load with pdf.js, and derive auto-suggested
 * image regions plus small thumbnails for every page. The pdf.js document is
 * kept in the result for rasterization during export.
 */
export async function openRedactPdf(
  file: File,
  options: OpenRedactPdfOptions = {}
): Promise<RedactPdfDocument> {
  checkPdfFileBasics(file);
  await checkPdfHeader(file);
  const rawBytes = new Uint8Array(await file.arrayBuffer());
  // Repair pass first: files with a damaged xref table would otherwise load
  // with silently dropped objects (empty pages in the exported output).
  // The repaired bytes drive both pdf.js and the in-place assembler.
  const originalBytes = repairPdfBytes(rawBytes);
  const pdf = await loadPdfFromBytes(originalBytes, file.name);
  const { signal, onProgress } = options;

  try {
    const total = pdf.numPages;
    if (!Number.isInteger(total) || total < 1) {
      throw new RedactPdfError("PDF_INVALID", "This PDF does not contain readable pages.");
    }
    if (total > OCR_FILE_LIMITS.maxPdfPages) {
      throw new RedactPdfError(
        "PAGE_LIMIT",
        `PDFs are limited to ${OCR_FILE_LIMITS.maxPdfPages} pages for local redaction.`
      );
    }

    const pages: RedactPdfPageInfo[] = [];
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      if (signal?.aborted) {
        throw new RedactPdfError("CANCELLED", "Opening the PDF was cancelled.");
      }
      onProgress?.({
        phase: "detecting",
        current: pageNumber,
        total,
        message: `Reading page ${pageNumber} of ${total}…`,
      });

      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      if (typeof page.getOperatorList !== "function") {
        throw new RedactPdfError("PDF_INVALID", "This PDF page does not expose a readable operator list.");
      }
      const ops = await page.getOperatorList();
      const opList = { fnArray: ops.fnArray, argsArray: ops.argsArray };
      const rects = extractImageRegions(opList, viewport, PDFJS_IMAGE_OP_CODES);
      const regions: RedactionRegion[] = rects.map((rect, index) => ({
        ...rect,
        id: `p${pageNumber}-r${index}`,
        pageNumber,
        source: "detected" as const,
        kind: "image" as const,
      }));
      // Per-paint-op placements, converted to viewport space so selected
      // regions can be mapped back to the image objects they cover.
      const imagePlacements = collectPaintedImageObjects(opList, viewport, PDFJS_IMAGE_OP_CODES)
        .map((placement) => ({ ...placement, rect: toViewportRect(placement.rect, viewport) }));
      const names: string[] = [];
      for (const placement of imagePlacements) {
        if (!placement.inline && placement.name && !names.includes(placement.name)) {
          names.push(placement.name);
        }
      }
      const hasInlineImages = imagePlacements.some((placement) => placement.inline);
      const thumbnailUrl = await renderPageThumbnail(page).catch(() => null);
      pages.push({
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        thumbnailUrl,
        regions,
        imageXObjectNames: names,
        imagePlacements,
        hasInlineImages,
      });
    }

    onProgress?.({ phase: "complete", current: total, total, message: "PDF ready for region review." });
    return { fileName: file.name, pageCount: total, pages, source: pdf, originalBytes };
  } catch (error) {
    try {
      await pdf.cleanup?.();
    } catch {
      // Cleanup is best-effort during failure paths.
    }
    throw error;
  }
}
