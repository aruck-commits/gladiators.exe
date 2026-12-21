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

export interface RedactionRegion extends RegionRect {
  id: string;
  pageNumber: number;
  source: RegionSource;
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
}

/** Structural subset of a pdf.js page proxy. */
export interface RasterizablePage {
  getViewport(params: { scale: number }): ViewportSize;
  getOperatorList?(): Promise<PdfOperatorList>;
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: ViewportSize;
    canvas?: HTMLCanvasElement;
  }): Promise<unknown>;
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
  signal?: AbortSignal;
  onProgress?: (progress: RedactionProgress) => void;
}

export interface FlattenedPageRegions {
  pageNumber: number;
  regionCount: number;
}

export interface FlattenResult {
  /** The redacted PDF. Original pixel data for selected regions is gone. */
  blob: Blob;
  fileName: string;
  pageCount: number;
  /** Per-page counts of regions that were destroyed (pages without regions are omitted). */
  flattenedRegions: FlattenedPageRegions[];
}
