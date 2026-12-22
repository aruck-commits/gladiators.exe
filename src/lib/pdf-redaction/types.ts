/**
 * Shared types for the PDF image-redaction engine (FLATTEN approach).
 *
 * All processing is 100% client-side: pages are rasterized locally, selected
 * region pixels are painted solid black, and a brand-new PDF is assembled
 * from the flattened images. No server endpoints, no uploads.
 */

/** A rectangle in one page's viewport coordinate space (top-left origin, y down, PDF points). */
export interface RegionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type RegionSource = "detected" | "manual";

/** One paint-image operator's placement: its bbox and, when available, the
 * name of the image XObject being painted (null for inline images).
 * Rects are in the page's viewport space (top-left origin, y down), and the
 * transformation matrix in effect is kept so regions can be mapped into the
 * image's own pixel space for precise (crop-style) blackouts. */
export interface PaintedImagePlacement {
  rect: RegionRect;
  name: string | null;
  inline: boolean;
  /** The CTM (6 values, PDF user space) in effect when the image was painted. */
  matrix: number[];
}

/** One image object to blackout, with the rectangles (in PDF user space,
 * bottom-left origin) that must be destroyed inside it. */
export interface ImageBlackoutJob {
  name: string;
  /** CTM in effect for placements of this object. */
  matrix: number[];
  /** Selected rectangles in PDF user space that intersect the image. */
  pdfRects: RegionRect[];
}

/**
 * What the user intends to hide inside a region:
 * - "image": the region covers picture content. When possible the underlying
 *   image object is replaced with black pixels in place, keeping the page's
 *   text selectable.
 * - "text": the region covers selectable text. Text cannot be erased from a
 *   content stream reliably in the browser, so the page is flattened.
 */
export type RegionKind = "image" | "text";

export interface RedactionRegion extends RegionRect {
  id: string;
  pageNumber: number;
  source: RegionSource;
  kind: RegionKind;
}

export interface ViewportSize {
  width: number;
  height: number;
}

/** Minimal structural shape of a pdf.js operator list. */
export interface PdfOperatorList {
  fnArray: readonly number[];
  argsArray: readonly unknown[];
}

/**
 * pdf.js operator codes the region detector reacts to. Passed in as plain
 * numbers so the region math stays pure and testable without loading pdf.js.
 */
export interface ImageOpCodes {
  transform: number;
  save: number;
  restore: number;
  paintImageXObject: number;
  paintInlineImageXObject: number;
  paintImageXObjectRepeat: number;
  paintImageMaskXObject: number;
}

export type RedactPdfErrorCode =
  | "NOT_IN_BROWSER"
  | "INVALID_FILE"
  | "FILE_TOO_LARGE"
  | "PAGE_LIMIT"
  | "PDF_INVALID"
  | "PDF_PASSWORD"
  | "CANCELLED"
  | "NO_REGIONS_SELECTED"
  | "INVALID_REGION"
  | "PAGE_OUT_OF_RANGE"
  | "RENDER_FAILED"
  | "ASSEMBLY_FAILED";

export class RedactPdfError extends Error {
  readonly code: RedactPdfErrorCode;

  constructor(code: RedactPdfErrorCode, message: string) {
    super(message);
    this.name = "RedactPdfError";
    this.code = code;
  }
}

export interface RedactionProgress {
  phase: "loading" | "detecting" | "rendering" | "assembling" | "complete";
  current?: number;
  total?: number;
  message: string;
}

export interface RedactPdfPageInfo {
  pageNumber: number;
  /** Page size in PDF points (pdf.js viewport at scale 1). */
  width: number;
  height: number;
  /** Small local data-URL preview, or null when the thumbnail could not be rendered. */
  thumbnailUrl: string | null;
  regions: RedactionRegion[];
  /** Names of image XObjects painted on the page (from the operator list). */
  imageXObjectNames: string[];
  /** Per-paint-op placements in viewport space, for region→object mapping. */
  imagePlacements: PaintedImagePlacement[];
  /** True when the page paints inline (BI…ID…EI) images that cannot be blacked out in place. */
  hasInlineImages: boolean;
}

/** Structural subset of a pdf.js page proxy. */
export interface RasterizablePage {
  getViewport(params: { scale: number }): ViewportSize;
  getOperatorList?(): Promise<PdfOperatorList>;
  /**
   * pdf.js `page.render()` returns a `RenderTask`, NOT a Promise. As of
   * pdfjs-dist 6.x the task object is not thenable (no `then`), so awaiting
   * it directly resolves immediately and races the actual canvas painting —
   * producing blank exports. Always await `task.promise` instead.
   */
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: ViewportSize;
    canvas?: HTMLCanvasElement;
  }): { promise: Promise<void> };
}

/** Structural subset of a pdf.js document proxy. */
export interface RasterizablePdf {
  numPages: number;
  getPage(pageNumber: number): Promise<RasterizablePage>;
  cleanup?(): Promise<unknown>;
}

export interface RedactPdfDocument {
  fileName: string;
  pageCount: number;
  pages: RedactPdfPageInfo[];
  /** pdf.js document proxy kept in memory for rasterization during export. Never serialized. */
  source: RasterizablePdf;
  /** Original file bytes, needed to copy pages that keep their text layer. */
  originalBytes: Uint8Array;
}

export interface OpenRedactPdfOptions {
  signal?: AbortSignal;
  onProgress?: (progress: RedactionProgress) => void;
}

export interface FlattenOptions {
  /** Device pixels per PDF point. Default 150/72 (≈150 DPI). */
  renderScale?: number;
  /** JPEG quality for flattened pages. Default 0.85. */
  jpegQuality?: number;
  /** Ignore per-page strategy and rasterize every page (fallback mode). */
  forceFlattenAll?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: RedactionProgress) => void;
}

export interface FlattenedPageRegions {
  pageNumber: number;
  regionCount: number;
}

/** How a page was redacted in the mixed pipeline. */
export type PageRedactionStrategy = "flatten" | "blackout" | "keep";

export interface FlattenResult {
  /** The redacted PDF. Original pixel data for selected regions is gone. */
  blob: Blob;
  fileName: string;
  pageCount: number;
  /** Per-page counts of regions that were destroyed (pages without regions are omitted). */
  flattenedRegions: FlattenedPageRegions[];
  /** Pages that kept their original text layer (copied, image objects blacked). */
  keptTextPages: number[];
  /** Pages that had to be flattened as images (text is no longer selectable there). */
  flattenedPages: number[];
  /** Number of image objects replaced with black pixels in place. */
  blackedImageObjects: number;
}
