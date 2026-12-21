/**
 * Flatten pipeline for PDF image redaction.
 *
 * The orchestrator is DOM-free and canvas-free: rasterization, pixel filling
 * and JPEG encoding are injected through `FlattenRasterizer`, and PDF
 * assembly through `FlattenAssembler`. That keeps the orchestration and all
 * validation unit-testable in jsdom with fake implementations.
 *
 * Guarantees enforced here:
 * - every selected region rect is validated (finite, positive, within page);
 * - page indices are validated against the document;
 * - ALL pages are rasterized and re-assembled, so the whole output document
 *   has uniform flattened provenance and no original vector/image data of
 *   selected regions can survive.
 */

import { redactedFileName } from "./filenames";
import {
  RedactPdfError,
  type FlattenOptions,
  type FlattenResult,
  type FlattenedPageRegions,
  type RasterizablePdf,
  type RedactionProgress,
  type RegionRect,
  type ViewportSize,
} from "./types";

export interface RasterizedPage {
  /** Opaque surface (a canvas in the browser implementation). */
  canvas: unknown;
  /** Raster dimensions in device pixels. */
  width: number;
  height: number;
}

export interface FlattenRasterizer {
  renderPage(
    source: RasterizablePdf,
    pageNumber: number,
    scale: number
  ): Promise<RasterizedPage>;
  /** Paint solid black over device-pixel rects. No padding is added. */
  fillRects(canvas: unknown, rects: RegionRect[]): void;
  encodeJpeg(
    canvas: unknown,
    quality: number
  ): Promise<{ bytes: Uint8Array; width: number; height: number }>;
  /** Optional best-effort cleanup of the raster surface. */
  releasePage?(canvas: unknown): void;
}

export interface FlattenAssembler {
  begin(title: string): Promise<void>;
  /** Add one page of `width`×`height` PDF points filled entirely with the JPEG. */
  addImagePage(
    width: number,
    height: number,
    jpeg: { bytes: Uint8Array; width: number; height: number }
  ): Promise<void>;
  save(): Promise<Uint8Array>;
}

/** Regions to destroy on one page; page dimensions are in PDF points. */
export interface FlattenSelection {
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  rects: RegionRect[];
}

export interface FlattenPipelineInput {
  source: RasterizablePdf;
  pageCount: number;
  fileName: string;
  selections: FlattenSelection[];
  rasterizer: FlattenRasterizer;
  assembler: FlattenAssembler;
  options?: FlattenOptions;
}

export const DEFAULT_RENDER_SCALE = 150 / 72;
export const DEFAULT_JPEG_QUALITY = 0.85;
/** Tolerance in points when validating rects against page bounds. */
export const REGION_BOUNDS_TOLERANCE = 0.5;

export const MIN_RENDER_SCALE = 0.5;
export const MAX_RENDER_SCALE = 4;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Validate one region rect against its page. Throws `INVALID_REGION` with a
 * message that never echoes document content.
 */
export function validateRegionRect(
  rect: RegionRect,
  pageWidth: number,
  pageHeight: number
): void {
  const values = [rect?.x, rect?.y, rect?.width, rect?.height];
  if (values.some((value) => typeof value !== "number" || !Number.isFinite(value))) {
    throw new RedactPdfError("INVALID_REGION", "A redaction region has invalid coordinates.");
  }
  if (rect.width <= 0 || rect.height <= 0) {
    throw new RedactPdfError("INVALID_REGION", "A redaction region has zero size and cannot be applied.");
  }
  if (rect.x < 0 || rect.y < 0) {
    throw new RedactPdfError("INVALID_REGION", "A redaction region starts outside the page.");
  }
  if (
    rect.x + rect.width > pageWidth + REGION_BOUNDS_TOLERANCE ||
    rect.y + rect.height > pageHeight + REGION_BOUNDS_TOLERANCE
  ) {
    throw new RedactPdfError("INVALID_REGION", "A redaction region extends past the page edge.");
  }
}

/**
 * Scale a point-space rect to device pixels, expanding outward by rounding
 * (≤1px) so no sliver of the original pixels remains, and clamping to the
 * raster bounds.
 */
export function scaleRegionToPixels(
  rect: RegionRect,
  scale: number,
  bounds: ViewportSize
): RegionRect {
  const x = Math.max(0, Math.floor(rect.x * scale));
  const y = Math.max(0, Math.floor(rect.y * scale));
  const x2 = Math.min(bounds.width, Math.ceil((rect.x + rect.width) * scale));
  const y2 = Math.min(bounds.height, Math.ceil((rect.y + rect.height) * scale));
  return { x, y, width: Math.max(0, x2 - x), height: Math.max(0, y2 - y) };
}

function checkAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new RedactPdfError("CANCELLED", "Redaction export was cancelled.");
  }
}

/**
 * Pure-ish flatten orchestrator. Runs entirely against the injected
 * rasterizer and assembler, so it is fully testable in jsdom.
 */
export async function runFlattenPipeline(input: FlattenPipelineInput): Promise<FlattenResult> {
  const { source, pageCount, fileName, selections, rasterizer, assembler, options } = input;

  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new RedactPdfError("PDF_INVALID", "This PDF does not contain readable pages.");
  }
  if (!Array.isArray(selections)) {
    throw new RedactPdfError("NO_REGIONS_SELECTED", "Select at least one region to redact.");
  }
  const totalRegionCount = selections.reduce((sum, selection) => sum + selection.rects.length, 0);
  if (totalRegionCount === 0) {
    throw new RedactPdfError("NO_REGIONS_SELECTED", "Select at least one region to redact.");
  }

  for (const selection of selections) {
    if (!Number.isInteger(selection.pageNumber) || selection.pageNumber < 1 || selection.pageNumber > pageCount) {
      throw new RedactPdfError(
        "PAGE_OUT_OF_RANGE",
        `A redaction region points at page ${selection.pageNumber}, which does not exist.`
      );
    }
    if (
      !Number.isFinite(selection.pageWidth) ||
      !Number.isFinite(selection.pageHeight) ||
      selection.pageWidth <= 0 ||
      selection.pageHeight <= 0
    ) {
      throw new RedactPdfError("INVALID_REGION", "A page has invalid dimensions.");
    }
    for (const rect of selection.rects) {
      validateRegionRect(rect, selection.pageWidth, selection.pageHeight);
    }
  }

  const optionsOrDefaults = options ?? {};
  const renderScale = clampNumber(
    optionsOrDefaults.renderScale ?? DEFAULT_RENDER_SCALE,
    MIN_RENDER_SCALE,
    MAX_RENDER_SCALE
  );
  const jpegQuality = clampNumber(optionsOrDefaults.jpegQuality ?? DEFAULT_JPEG_QUALITY, 0.1, 1);
  const onProgress = optionsOrDefaults.onProgress;
  const signal = optionsOrDefaults.signal;
  const selectionsByPage = new Map<number, FlattenSelection>(
    selections.map((selection) => [selection.pageNumber, selection])
  );

  try {
    await assembler.begin(redactedFileName(fileName));
  } catch (error) {
    if (error instanceof RedactPdfError) throw error;
    throw new RedactPdfError("ASSEMBLY_FAILED", "The redacted PDF could not be initialized.");
  }

  const flattenedRegions: FlattenedPageRegions[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      checkAborted(signal);
      const selection = selectionsByPage.get(pageNumber);
      onProgress?.({
        phase: "rendering",
        current: pageNumber,
        total: pageCount,
        message:
          selection && selection.rects.length > 0
            ? `Redacting and flattening page ${pageNumber} of ${pageCount}…`
            : `Flattening page ${pageNumber} of ${pageCount}…`,
      });

      const rasterized = await rasterizer.renderPage(source, pageNumber, renderScale);
      try {
        if (selection && selection.rects.length > 0) {
          const pixelRects = selection.rects
            .map((rect) => scaleRegionToPixels(rect, renderScale, rasterized))
            .filter((rect) => rect.width > 0 && rect.height > 0);
          rasterizer.fillRects(rasterized.canvas, pixelRects);
          flattenedRegions.push({ pageNumber, regionCount: selection.rects.length });
        }
        const jpeg = await rasterizer.encodeJpeg(rasterized.canvas, jpegQuality);
        const pageWidth = rasterized.width / renderScale;
        const pageHeight = rasterized.height / renderScale;
        await assembler.addImagePage(pageWidth, pageHeight, jpeg);
      } finally {
        rasterizer.releasePage?.(rasterized.canvas);
      }
    }

    checkAborted(signal);
    onProgress?.({ phase: "assembling", current: pageCount, total: pageCount, message: "Assembling the redacted PDF…" });
    const bytes = await assembler.save();
    onProgress?.({ phase: "complete", current: pageCount, total: pageCount, message: "Redacted PDF ready." });

    return {
      blob: new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
      fileName: redactedFileName(fileName),
      pageCount,
      flattenedRegions,
    };
  } catch (error) {
    if (error instanceof RedactPdfError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new RedactPdfError("CANCELLED", "Redaction export was cancelled.");
    }
    throw new RedactPdfError(
      "RENDER_FAILED",
      `A page could not be rasterized: ${error instanceof Error ? error.message : "unknown error"}`
    );
  }
}

export type { RedactionProgress };
