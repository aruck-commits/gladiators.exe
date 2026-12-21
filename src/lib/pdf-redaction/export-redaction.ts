/**
 * Public export entry: wires the pure flatten pipeline to the browser
 * rasterizer and the pdf-lib assembler, after validating the selection
 * against the opened document.
 */

import { createBrowserRasterizer } from "./canvas-io";
import { runFlattenPipeline, type FlattenSelection } from "./flatten";
import { createPdfAssembler } from "./pdf-assemble";
import {
  RedactPdfError,
  type FlattenOptions,
  type FlattenResult,
  type RedactPdfDocument,
  type RedactionRegion,
  type RegionRect,
} from "./types";

function buildSelections(
  doc: RedactPdfDocument,
  selectedRegions: readonly RedactionRegion[]
): FlattenSelection[] {
  const pageDims = new Map<number, { width: number; height: number }>(
    doc.pages.map((page) => [page.pageNumber, { width: page.width, height: page.height }])
  );
  const byPage = new Map<number, { width: number; height: number; rects: RegionRect[] }>();

  for (const region of selectedRegions) {
    const dims = pageDims.get(region?.pageNumber);
    if (!dims) {
      throw new RedactPdfError(
        "PAGE_OUT_OF_RANGE",
        `A redaction region points at page ${String(region?.pageNumber ?? "?")}, which is not part of this document.`
      );
    }
    const entry = byPage.get(region.pageNumber) ?? { ...dims, rects: [] };
    entry.rects.push({ x: region.x, y: region.y, width: region.width, height: region.height });
    byPage.set(region.pageNumber, entry);
  }

  return [...byPage.entries()].map(([pageNumber, entry]) => ({
    pageNumber,
    pageWidth: entry.width,
    pageHeight: entry.height,
    rects: entry.rects,
  }));
}

/**
 * Flatten the document and destroy the selected regions' pixels.
 * Throws `RedactPdfError` (never swallows) when validation or processing fails.
 */
export async function runRedactionExport(
  doc: RedactPdfDocument,
  selectedRegions: readonly RedactionRegion[],
  options: FlattenOptions = {}
): Promise<FlattenResult> {
  if (!doc || !doc.source || !Array.isArray(doc.pages)) {
    throw new RedactPdfError("PDF_INVALID", "No PDF is open for redaction.");
  }
  const selections = buildSelections(doc, selectedRegions);
  return runFlattenPipeline({
    source: doc.source,
    pageCount: doc.pageCount,
    fileName: doc.fileName,
    selections,
    rasterizer: createBrowserRasterizer(),
    assembler: createPdfAssembler(),
    options,
  });
}
