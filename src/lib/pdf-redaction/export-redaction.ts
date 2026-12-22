/**
 * Public export entry: wires the mixed redaction pipeline to the browser
 * rasterizer and the pdf-lib assembler, after validating the selection
 * against the opened document.
 *
 * Strategy per page (see flatten.decidePageStrategy):
 * - text regions selected  → the page is flattened (text stops being
 *   selectable there; content-stream text erasure is not trustworthy);
 * - only image regions     → the painted image XObjects covered by those
 *   regions are replaced with opaque black streams and the page is copied,
 *   keeping its text layer;
 * - nothing selected       → the page is copied unchanged.
 *
 * If the original PDF cannot be opened for copying (encryption, damage), the
 * whole export falls back to the previous full-flatten behaviour so the user
 * always gets an honestly redacted file.
 */

import { createBrowserRasterizer, editImageRegions } from "./canvas-io";
import { runFlattenPipeline, type FlattenSelection } from "./flatten";
import { createPdfAssembler } from "./pdf-assemble";
import { rectsOverlap } from "./regions";
import {
  RedactPdfError,
  type FlattenOptions,
  type FlattenResult,
  type ImageBlackoutJob,
  type RedactPdfDocument,
  type RedactionRegion,
} from "./types";

function buildSelections(
  doc: RedactPdfDocument,
  selectedRegions: readonly RedactionRegion[]
): { selections: FlattenSelection[]; jobsByPage: Map<number, ImageBlackoutJob[]> } {
  const pageById = new Map(
    doc.pages.map((page) => [page.pageNumber, page] as const)
  );
  const byPage = new Map<number, RedactionRegion[]>();

  for (const region of selectedRegions) {
    const page = pageById.get(region?.pageNumber);
    if (!page) {
      throw new RedactPdfError(
        "PAGE_OUT_OF_RANGE",
        `A redaction region points at page ${String(region?.pageNumber ?? "?")}, which is not part of this document.`
      );
    }
    const entry = byPage.get(region.pageNumber) ?? [];
    entry.push(region);
    byPage.set(region.pageNumber, entry);
  }

  const jobsByPage = new Map<number, ImageBlackoutJob[]>();
  const selections: FlattenSelection[] = [...byPage.entries()].map(([pageNumber, regions]) => {
    const page = pageById.get(pageNumber)!;
    // Map selected image-kind regions back to the image XObjects whose
    // painted placement intersects them. Rects are converted to PDF user
    // space (bottom-left origin) so the assembler can invert the placement
    // matrix into the image's own pixel space for precise blackouts.
    const jobMap = new Map<string, ImageBlackoutJob>();
    for (const region of regions) {
      if (region.kind !== "image") continue;
      const pdfRect = {
        x: region.x,
        y: page.height - region.y - region.height,
        width: region.width,
        height: region.height,
      };
      for (const placement of page.imagePlacements) {
        if (placement.inline || !placement.name) continue;
        if (!rectsOverlap(region, placement.rect)) continue;
        const matrixKey = placement.matrix.join(",");
        const key = `${placement.name}|${matrixKey}`;
        const job = jobMap.get(key) ?? { name: placement.name, matrix: placement.matrix, pdfRects: [] };
        job.pdfRects.push(pdfRect);
        jobMap.set(key, job);
      }
    }
    if (jobMap.size > 0) {
      jobsByPage.set(pageNumber - 1, [...jobMap.values()]);
    }
    const rects = regions.map((region) => ({
      x: region.x,
      y: region.y,
      width: region.width,
      height: region.height,
    }));
    return {
      pageNumber,
      pageWidth: page.width,
      pageHeight: page.height,
      rects,
      textRegionCount: regions.filter((region) => region.kind === "text").length,
      imageRegionCount: regions.filter((region) => region.kind === "image").length,
    };
  });

  return { selections, jobsByPage };
}

function inlineImagePages(doc: RedactPdfDocument): Set<number> {
  return new Set(
    doc.pages.filter((page) => page.hasInlineImages).map((page) => page.pageNumber - 1)
  );
}

/**
 * Redact the document with the per-page mixed strategy. Throws
 * `RedactPdfError` (never swallows) when validation or processing fails.
 */
export async function runRedactionExport(
  doc: RedactPdfDocument,
  selectedRegions: readonly RedactionRegion[],
  options: FlattenOptions = {}
): Promise<FlattenResult> {
  if (!doc || !doc.source || !Array.isArray(doc.pages)) {
    throw new RedactPdfError("PDF_INVALID", "No PDF is open for redaction.");
  }
  if (!(doc.originalBytes instanceof Uint8Array) || doc.originalBytes.byteLength === 0) {
    throw new RedactPdfError("PDF_INVALID", "The original PDF bytes are unavailable for export.");
  }
  const { selections, jobsByPage } = buildSelections(doc, selectedRegions);

  try {
    return await runFlattenPipeline({
      source: doc.source,
      pageCount: doc.pageCount,
      fileName: doc.fileName,
      originalBytes: doc.originalBytes,
      selections,
      imageJobsByPage: jobsByPage,
      inlineImagePages: inlineImagePages(doc),
      rasterizer: createBrowserRasterizer(),
      assembler: createPdfAssembler(editImageRegions),
      options,
    });
  } catch (error) {
    // Fallback: when the original cannot be opened/copied at all (encryption,
    // structural damage), run the guaranteed full-flatten export so the
    // selection is still destroyed — with the text trade-off stated honestly
    // in the UI and result summary.
    if (error instanceof RedactPdfError && error.code === "ASSEMBLY_FAILED") {
      return runFlattenPipeline({
        source: doc.source,
        pageCount: doc.pageCount,
        fileName: doc.fileName,
        originalBytes: doc.originalBytes,
        selections,
        imageJobsByPage: new Map(),
        inlineImagePages: new Set(),
        rasterizer: createBrowserRasterizer(),
        assembler: createFlattenOnlyAssembler(),
        options: { ...options, forceFlattenAll: true },
      });
    }
    throw error;
  }
}

/**
 * Assembler used only for the full-flatten fallback: copies nothing and
 * blacks nothing — every page comes from the rasterizer.
 */
function createFlattenOnlyAssembler() {
  const inner = createPdfAssembler();
  return {
    ...inner,
    async begin(title: string): Promise<void> {
      // Null original: no page is ever copied in the flatten-only fallback.
      await inner.begin(title, null);
    },
  };
}
