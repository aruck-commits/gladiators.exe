/**
 * PDF image-redaction engine (FLATTEN approach), 100% client-side.
 *
 * Exports:
 * - `openRedactPdf(file, options?)` — validate + load a PDF, auto-suggest
 *   image regions and render thumbnails. Limits: 25 MB / 30 pages (shared
 *   with OCR's documented constants).
 * - `runRedactionExport(doc, selectedRegions, options?)` — rasterize every
 *   page, paint selected rects solid black, and assemble a new PDF whose
 *   pages are flattened images. Returns a downloadable Blob.
 */

export { RedactPdfError } from "./types";
export type {
  FlattenedPageRegions,
  FlattenOptions,
  FlattenResult,
  ImageBlackoutJob,
  ImageOpCodes,
  OpenRedactPdfOptions,
  PaintedImagePlacement,
  PdfOperatorList,
  RasterizablePage,
  RasterizablePdf,
  RedactPdfDocument,
  RedactPdfErrorCode,
  RedactPdfPageInfo,
  RedactionProgress,
  RedactionRegion,
  RegionKind,
  RegionRect,
  RegionSource,
  ViewportSize,
} from "./types";

export { openRedactPdf, checkPdfFileBasics, PDF_RENDER_DPI, PDF_RENDER_SCALE } from "./pdf-loader";
export { runRedactionExport } from "./export-redaction";
export { redactedFileName, sanitizeBaseName } from "./filenames";
export {
  extractImageRegions,
  mergeRects,
  clampToViewport,
  rectsOverlap,
  toViewportRect,
  imageBoundingBox,
  applyMatrix,
  multiplyMatrices,
  DEFAULT_MIN_REGION_SIZE,
} from "./regions";
export {
  validateRegionRect,
  scaleRegionToPixels,
  DEFAULT_JPEG_QUALITY,
  DEFAULT_RENDER_SCALE,
  runFlattenPipeline,
} from "./flatten";
export type { FlattenAssembler, FlattenRasterizer, FlattenSelection } from "./flatten";
