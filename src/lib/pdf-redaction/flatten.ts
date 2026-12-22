/**
 * Mixed redaction pipeline for PDFs.
 *
 * Per-page strategy, decided by a pure function so it stays unit-testable:
 * - "flatten":  the page is rasterized and re-assembled as an image. Used when
 *   the user redacts text there (browser content-stream surgery is not
 *   reliable enough to guarantee erasure) — text stops being selectable on
 *   that page only.
 * - "blackout": image XObjects painted on the page are replaced with black
 *   pixel streams in place, and the page is copied with its original text
 *   layer intact.
 * - "keep":     nothing selected — page copied unchanged.
 *
 * The orchestrator is DOM-free and canvas-free: rasterization, pixel filling
 * and JPEG encoding are injected through `FlattenRasterizer`, and PDF
 * assembly through `FlattenAssembler`. Guarantees enforced here:
 * - every selected region rect is validated (finite, positive, within page);
 * - page indices are validated against the document;
 * - no selected region survives: text regions are destroyed by flattening,
 *   image regions by replacing their image objects with opaque black.
 */

import { redactedFileName } from "./filenames";
import {
  RedactPdfError,
  type FlattenOptions,
  type FlattenResult,
  type FlattenedPageRegions,
  type ImageBlackoutJob,
  type PageRedactionStrategy,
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
  /**
   * Prepare the output document. `originalBytes` may be null in the
   * full-flatten fallback, where no original page is ever copied.
   */
  begin(title: string, originalBytes: Uint8Array | null): Promise<void>;
  /** Add one page of `width`×`height` PDF points filled entirely with the JPEG. */
  addImagePage(
    width: number,
    height: number,
    jpeg: { bytes: Uint8Array; width: number; height: number }
  ): Promise<void>;
  /**
   * Redact the named image objects of the given (zero-based) original page.
   * Each job carries the selected rectangles in PDF user space; supported
   * JPEG objects are edited precisely (crop-style), others fall back to a
   * whole-object blackout. Returns the number of jobs completed; anything
   * short of `jobs.length` makes the caller flatten that page instead.
   */
  blackoutImages(pageIndex: number, jobs: readonly ImageBlackoutJob[]): Promise<number>;
  /** Append the original (already blacked) page, preserving its text layer. */
  addOriginalPage(pageIndex: number): Promise<void>;
  /**
   * MIXED mode only: replace the original page at `pageIndex` with a new page
   * of `width`×`height` points showing the rasterized JPEG full-bleed,
   * destroying the page's original content and image data in place.
   */
  replacePageWithImage(
    pageIndex: number,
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
  /** Regions the user marked as covering text. */
  textRegionCount: number;
  /** Regions the user marked as covering picture content. */
  imageRegionCount: number;
}

/** Static per-page facts needed to choose a strategy. */
export interface PageStrategyFacts {
  textRegionCount: number;
  imageRegionCount: number;
  hasInlineImages: boolean;
}

/**
 * Decide how one page is redacted. Pure and deterministic.
 * - any text region → flatten (cannot guarantee text erasure otherwise);
 * - only image regions → blackout the image objects, keep the text layer;
 *   pages that paint inline images fall back to flattening because inline
 *   images are embedded in the content stream and cannot be replaced safely;
 * - nothing selected → keep the page as-is.
 */
export function decidePageStrategy(facts: PageStrategyFacts): PageRedactionStrategy {
  if (facts.textRegionCount > 0) return "flatten";
  if (facts.imageRegionCount > 0) {
    return facts.hasInlineImages ? "flatten" : "blackout";
  }
  return "keep";
}

export interface FlattenPipelineInput {
  source: RasterizablePdf;
  pageCount: number;
  fileName: string;
  /** Original PDF file bytes; pages that keep their text are copied from these. */
  originalBytes: Uint8Array;
  selections: FlattenSelection[];
  /** Zero-based page index → image blackout jobs (object + mapped rects). */
  imageJobsByPage: ReadonlyMap<number, readonly ImageBlackoutJob[]>;
  /** Zero-based page index → true when the page paints inline images. */
  inlineImagePages: ReadonlySet<number>;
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
 * Mixed orchestrator. Runs entirely against the injected rasterizer and
 * assembler, so it is fully testable in jsdom.
 */
export async function runFlattenPipeline(input: FlattenPipelineInput): Promise<FlattenResult> {
  const {
    source,
    pageCount,
    fileName,
    originalBytes,
    selections,
    imageJobsByPage,
    inlineImagePages,
    rasterizer,
    assembler,
    options,
  } = input;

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
  const forceFlattenAll = optionsOrDefaults.forceFlattenAll === true;
  const selectionsByPage = new Map<number, FlattenSelection>(
    selections.map((selection) => [selection.pageNumber, selection])
  );

  if (!forceFlattenAll && !(originalBytes instanceof Uint8Array && originalBytes.byteLength > 0)) {
    throw new RedactPdfError("PDF_INVALID", "The original PDF bytes are unavailable for export.");
  }

  try {
    await assembler.begin(redactedFileName(fileName), forceFlattenAll ? null : originalBytes);
  } catch (error) {
    if (error instanceof RedactPdfError) throw error;
    throw new RedactPdfError("ASSEMBLY_FAILED", "The redacted PDF could not be initialized.");
  }

  const flattenedRegions: FlattenedPageRegions[] = [];
  const keptTextPages: number[] = [];
  const flattenedPages: number[] = [];
  let blackedImageObjects = 0;

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      checkAborted(signal);
      const pageIndex = pageNumber - 1;
      const selection = selectionsByPage.get(pageNumber);
      const strategy: PageRedactionStrategy = forceFlattenAll
        ? "flatten"
        : decidePageStrategy({
            textRegionCount: selection?.textRegionCount ?? 0,
            imageRegionCount: selection?.imageRegionCount ?? 0,
            hasInlineImages: inlineImagePages.has(pageIndex),
          });

      onProgress?.({
        phase: "rendering",
        current: pageNumber,
        total: pageCount,
        message:
          strategy === "flatten"
            ? `Redacting page ${pageNumber} of ${pageCount}…`
            : strategy === "blackout"
              ? `Redacting images on page ${pageNumber} — text stays selectable…`
              : `Copying page ${pageNumber} of ${pageCount}…`,
      });

      if (strategy === "keep") {
        // MIXED mode: the page already exists in place — nothing to do.
        if (forceFlattenAll) {
          // Unreachable by strategy decision, kept for type completeness.
        }
        keptTextPages.push(pageNumber);
        continue;
      }

      if (strategy === "blackout") {
        const jobs = imageJobsByPage.get(pageIndex) ?? [];
        let replaced = 0;
        if (jobs.length > 0) {
          try {
            replaced = await assembler.blackoutImages(pageIndex, jobs);
          } catch (error) {
            if (error instanceof RedactPdfError) throw error;
            replaced = 0;
          }
        }
        if (jobs.length > 0 && replaced === jobs.length) {
          keptTextPages.push(pageNumber);
          blackedImageObjects += replaced;
          if (selection) {
            flattenedRegions.push({ pageNumber, regionCount: selection.rects.length });
          }
          continue;
        }
        // No replaceable image objects were found (unexpected) — fall back to
        // flattening so the selected region is still destroyed.
      }

      // Flatten this page in place (text on this page stops being selectable).
      const rasterized = await rasterizer.renderPage(source, pageNumber, renderScale);
      try {
        const pixelRects =
          selection && selection.rects.length > 0
            ? selection.rects
                .map((rect) => scaleRegionToPixels(rect, renderScale, rasterized))
                .filter((rect) => rect.width > 0 && rect.height > 0)
            : [];
        if (pixelRects.length > 0 && selection) {
          rasterizer.fillRects(rasterized.canvas, pixelRects);
          flattenedRegions.push({ pageNumber, regionCount: selection.rects.length });
        }
        const jpeg = await rasterizer.encodeJpeg(rasterized.canvas, jpegQuality);
        rasterizer.releasePage?.(rasterized.canvas);
        if (forceFlattenAll) {
          await assembler.addImagePage(jpeg.width / renderScale, jpeg.height / renderScale, jpeg);
        } else {
          await assembler.replacePageWithImage(
            pageIndex,
            rasterized.width / renderScale,
            rasterized.height / renderScale,
            jpeg
          );
        }
        flattenedPages.push(pageNumber);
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
      keptTextPages,
      flattenedPages,
      blackedImageObjects,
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
