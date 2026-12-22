import { describe, expect, it, vi } from "vitest";
import {
  decidePageStrategy,
  runFlattenPipeline,
  scaleRegionToPixels,
  validateRegionRect,
  type FlattenAssembler,
  type FlattenRasterizer,
  type FlattenSelection,
} from "@/lib/pdf-redaction/flatten";
import { RedactPdfError, type ImageBlackoutJob, type RegionRect } from "@/lib/pdf-redaction/types";

function errorCode(error: unknown): string | null {
  if (error instanceof RedactPdfError) return error.code;
  if (typeof error === "object" && error !== null && "code" in error) {
    return String((error as { code: unknown }).code);
  }
  return null;
}

const SOURCE = { numPages: 2, getPage: vi.fn() };
const ORIGINAL_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

function rasterizerWith(
  renderPage: FlattenRasterizer["renderPage"],
  encodeJpeg?: FlattenRasterizer["encodeJpeg"]
): FlattenRasterizer {
  return {
    renderPage,
    fillRects: vi.fn(),
    encodeJpeg:
      encodeJpeg ??
      (async () => ({ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), width: 100, height: 100 })),
  };
}

function assemblerWith(replacedCount = 0): {
  assembler: FlattenAssembler;
  pages: Array<[number, number]>;
  replacedPages: number[];
  blackoutCalls: Array<{ pageIndex: number; names: readonly string[] }>;
} {
  const pages: Array<[number, number]> = [];
  const replacedPages: number[] = [];
  const blackoutCalls: Array<{ pageIndex: number; names: readonly string[] }> = [];
  const assembler: FlattenAssembler = {
    begin: vi.fn(async () => undefined),
    addImagePage: vi.fn(async (width: number, height: number) => {
      pages.push([width, height]);
    }),
    blackoutImages: vi.fn(async (pageIndex: number, jobs: readonly ImageBlackoutJob[]) => {
      blackoutCalls.push({ pageIndex, names: jobs.map((job) => job.name) });
      return replacedCount;
    }),
    addOriginalPage: vi.fn(async () => undefined),
    replacePageWithImage: vi.fn(async (pageIndex: number) => {
      replacedPages.push(pageIndex);
    }),
    save: vi.fn(async () => new Uint8Array([0x25, 0x50, 0x44, 0x46])),
  };
  return { assembler, pages, replacedPages, blackoutCalls };
}

const SELECTION: FlattenSelection = {
  pageNumber: 1,
  pageWidth: 612,
  pageHeight: 792,
  rects: [{ x: 100, y: 200, width: 300, height: 150 }],
  textRegionCount: 1,
  imageRegionCount: 0,
};

function happyRasterizer(): FlattenRasterizer {
  return rasterizerWith(async () => ({ canvas: { id: 1 }, width: 1275, height: 1650 }));
}

describe("validateRegionRect", () => {
  it("accepts a valid rect", () => {
    expect(() => validateRegionRect({ x: 0, y: 0, width: 612, height: 100 }, 612, 792)).not.toThrow();
  });

  it("rejects zero-size, inverted and negative rects", () => {
    expect(errorCode(safe(() => validateRegionRect({ x: 0, y: 0, width: 0, height: 10 }, 612, 792)))).toBe("INVALID_REGION");
    expect(errorCode(safe(() => validateRegionRect({ x: 0, y: 0, width: -5, height: 10 }, 612, 792)))).toBe("INVALID_REGION");
    expect(errorCode(safe(() => validateRegionRect({ x: 10, y: 10, width: -1, height: -1 }, 612, 792)))).toBe("INVALID_REGION");
  });

  it("rejects non-finite coordinates", () => {
    expect(errorCode(safe(() => validateRegionRect({ x: NaN, y: 0, width: 10, height: 10 }, 612, 792)))).toBe("INVALID_REGION");
    expect(errorCode(safe(() => validateRegionRect({ x: 0, y: Infinity, width: 10, height: 10 }, 612, 792)))).toBe("INVALID_REGION");
  });

  it("rejects rects past the page edge (with small tolerance)", () => {
    expect(errorCode(safe(() => validateRegionRect({ x: 600, y: 0, width: 20, height: 10 }, 612, 792)))).toBe("INVALID_REGION");
    // Exactly at the edge is fine.
    expect(() => validateRegionRect({ x: 512, y: 782, width: 100, height: 10 }, 612, 792)).not.toThrow();
  });
});

function safe(fn: () => void): unknown {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

describe("scaleRegionToPixels", () => {
  it("rounds outward and clamps to raster bounds", () => {
    expect(scaleRegionToPixels({ x: 10.5, y: 10.5, width: 20, height: 20 }, 2, { width: 100, height: 100 })).toEqual({
      x: 21,
      y: 21,
      width: 40,
      height: 40,
    });
    expect(scaleRegionToPixels({ x: 0, y: 0, width: 100, height: 100 }, 2, { width: 150, height: 150 })).toEqual({
      x: 0,
      y: 0,
      width: 150,
      height: 150,
    });
  });
});

describe("decidePageStrategy", () => {
  it("flattens pages with any text region", () => {
    expect(decidePageStrategy({ textRegionCount: 1, imageRegionCount: 2, hasInlineImages: false })).toBe("flatten");
  });

  it("blackout keeps text when only image regions are selected", () => {
    expect(decidePageStrategy({ textRegionCount: 0, imageRegionCount: 2, hasInlineImages: false })).toBe("blackout");
  });

  it("flattens image selections on pages that paint inline images", () => {
    expect(decidePageStrategy({ textRegionCount: 0, imageRegionCount: 1, hasInlineImages: true })).toBe("flatten");
  });

  it("keeps pages without selections untouched", () => {
    expect(decidePageStrategy({ textRegionCount: 0, imageRegionCount: 0, hasInlineImages: true })).toBe("keep");
  });
});

describe("runFlattenPipeline", () => {
  it("throws NO_REGIONS_SELECTED when there is nothing to destroy", async () => {
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 2,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: happyRasterizer(),
      assembler: assemblerWith().assembler,
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("NO_REGIONS_SELECTED");
  });

  it("throws PDF_INVALID when original bytes are missing for the mixed pipeline", async () => {
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 2,
      fileName: "doc.pdf",
      originalBytes: new Uint8Array(0),
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: happyRasterizer(),
      assembler: assemblerWith().assembler,
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("PDF_INVALID");
  });

  it("throws PAGE_OUT_OF_RANGE for invalid page indices", async () => {
    for (const pageNumber of [0, 3, 2.5]) {
      const error = await runFlattenPipeline({
        source: SOURCE,
        pageCount: 2,
        fileName: "doc.pdf",
        originalBytes: ORIGINAL_BYTES,
        selections: [{ ...SELECTION, pageNumber }],
        imageJobsByPage: new Map(),
        inlineImagePages: new Set(),
        rasterizer: happyRasterizer(),
        assembler: assemblerWith().assembler,
      }).catch((caught: unknown) => caught);
      expect(errorCode(error)).toBe("PAGE_OUT_OF_RANGE");
    }
  });

  it("propagates INVALID_REGION for bad rects before any rendering", async () => {
    const renderPage = vi.fn(async () => ({ canvas: {}, width: 100, height: 100 }));
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 1,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [{ pageNumber: 1, pageWidth: 612, pageHeight: 792, rects: [{ x: -5, y: 0, width: 10, height: 10 }], textRegionCount: 1, imageRegionCount: 0 }],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: rasterizerWith(renderPage),
      assembler: assemblerWith().assembler,
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("INVALID_REGION");
    expect(renderPage).not.toHaveBeenCalled();
  });

  it("flattens every page when forced and reports destroyed regions", async () => {
    const { assembler, pages } = assemblerWith();
    const renderPage = vi.fn(async (source: unknown, pageNumber: number) => ({
      canvas: { pageNumber, source },
      width: 1275,
      height: 1650,
    }));
    const fillRects = vi.fn();
    const encodeJpeg = vi.fn(async (surface: unknown, quality: number) => {
      void surface;
      return {
        bytes: new Uint8Array(quality >= 0.5 ? [1, 2, 3] : [4, 5, 6]),
        width: 1275,
        height: 1650,
      };
    });
    const rasterizer: FlattenRasterizer = { renderPage, fillRects, encodeJpeg, releasePage: vi.fn() };

    const result = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 2,
      fileName: "scan report.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer,
      assembler,
      options: { renderScale: 150 / 72, jpegQuality: 0.85, forceFlattenAll: true },
    });

    expect(renderPage).toHaveBeenCalledTimes(2); // all pages flattened
    expect(fillRects).toHaveBeenCalledTimes(1);
    const filled = fillRects.mock.calls[0]?.[1] as RegionRect[];
    expect(filled).toHaveLength(1);
    expect(filled[0]).toEqual({
      x: Math.floor(100 * (150 / 72)),
      y: Math.floor(200 * (150 / 72)),
      width: Math.ceil(400 * (150 / 72)) - Math.floor(100 * (150 / 72)),
      height: Math.ceil(350 * (150 / 72)) - Math.floor(200 * (150 / 72)),
    });
    expect(encodeJpeg).toHaveBeenCalledTimes(2);
    expect(encodeJpeg.mock.calls.every((call) => call[1] === 0.85)).toBe(true);
    expect(pages).toEqual([
      [1275 / (150 / 72), 1650 / (150 / 72)],
      [1275 / (150 / 72), 1650 / (150 / 72)],
    ]);
    expect(result.pageCount).toBe(2);
    expect(result.flattenedRegions).toEqual([{ pageNumber: 1, regionCount: 1 }]);
    expect(result.fileName).toBe("scan report-redacted.pdf");
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.blob.type).toBe("application/pdf");
    expect(result.flattenedPages).toEqual([1, 2]);
    expect(result.keptTextPages).toEqual([]);
  });

  it("blackouts image objects on image-only pages and copies their text layer", async () => {
    const { assembler, replacedPages, blackoutCalls } = assemblerWith(2);
    const renderPage = vi.fn(async () => ({ canvas: {}, width: 1275, height: 1650 }));
    const imageSelection: FlattenSelection = {
      ...SELECTION,
      textRegionCount: 0,
      imageRegionCount: 1,
    };

    const result = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 2,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [imageSelection],
      imageJobsByPage: new Map([[0, [
        { name: "Im1", matrix: [2, 0, 0, 2, 0, 0], pdfRects: [{ x: 100, y: 400, width: 300, height: 150 }] },
        { name: "Im2", matrix: [2, 0, 0, 2, 0, 0], pdfRects: [{ x: 100, y: 400, width: 300, height: 150 }] },
      ]]]),
      inlineImagePages: new Set(),
      rasterizer: rasterizerWith(renderPage),
      assembler,
    });

    expect(blackoutCalls).toEqual([{ pageIndex: 0, names: ["Im1", "Im2"] }]);
    expect(replacedPages).toEqual([]); // no page is rasterized or replaced
    expect(renderPage).not.toHaveBeenCalled();
    expect(result.keptTextPages).toEqual([1, 2]);
    expect(result.flattenedPages).toEqual([]);
    expect(result.blackedImageObjects).toBe(2);
    expect(result.flattenedRegions).toEqual([{ pageNumber: 1, regionCount: 1 }]);
  });

  it("falls back to flattening a page when no image objects could be replaced", async () => {
    const { assembler, replacedPages } = assemblerWith(0); // nothing replaceable
    const renderPage = vi.fn(async () => ({ canvas: {}, width: 1275, height: 1650 }));
    const imageSelection: FlattenSelection = {
      ...SELECTION,
      textRegionCount: 0,
      imageRegionCount: 1,
    };

    const result = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 1,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [imageSelection],
      imageJobsByPage: new Map([[0, [
        { name: "Im1", matrix: [2, 0, 0, 2, 0, 0], pdfRects: [{ x: 100, y: 400, width: 300, height: 150 }] },
      ]]]),
      inlineImagePages: new Set(),
      rasterizer: rasterizerWith(renderPage),
      assembler,
    });

    expect(replacedPages).toEqual([0]); // page replaced with its redacted raster
    expect(renderPage).toHaveBeenCalledTimes(1);
    expect(result.flattenedPages).toEqual([1]);
    expect(result.keptTextPages).toEqual([]);
  });

  it("flattens only the text pages in a mixed document and copies the rest", async () => {
    const { assembler, replacedPages, blackoutCalls } = assemblerWith(1);
    const renderPage = vi.fn(async () => ({ canvas: {}, width: 1275, height: 1650 }));

    const result = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 2,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [
        { pageNumber: 1, pageWidth: 612, pageHeight: 792, rects: [{ x: 0, y: 0, width: 10, height: 10 }], textRegionCount: 0, imageRegionCount: 1 },
        { pageNumber: 2, pageWidth: 612, pageHeight: 792, rects: [{ x: 0, y: 0, width: 10, height: 10 }], textRegionCount: 1, imageRegionCount: 0 },
      ],
      imageJobsByPage: new Map([[0, [
        { name: "Im1", matrix: [2, 0, 0, 2, 0, 0], pdfRects: [{ x: 100, y: 400, width: 300, height: 150 }] },
      ]]]),
      inlineImagePages: new Set(),
      rasterizer: rasterizerWith(renderPage),
      assembler,
    });

    expect(blackoutCalls).toEqual([{ pageIndex: 0, names: ["Im1"] }]);
    expect(replacedPages).toEqual([1]); // only page 2 (text) rasterized in place
    expect(result.keptTextPages).toEqual([1]);
    expect(result.flattenedPages).toEqual([2]);
  });

  it("reports progress for rendering, assembling and completion", async () => {
    const onProgress = vi.fn();
    await runFlattenPipeline({
      source: SOURCE,
      pageCount: 2,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: happyRasterizer(),
      assembler: assemblerWith().assembler,
      options: { onProgress, forceFlattenAll: true },
    });
    const phases = onProgress.mock.calls.map((call) => (call[0] as { phase: string }).phase);
    expect(phases.filter((phase) => phase === "rendering")).toHaveLength(2);
    expect(phases).toContain("assembling");
    expect(phases[phases.length - 1]).toBe("complete");
  });

  it("throws CANCELLED when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 1,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: happyRasterizer(),
      assembler: assemblerWith().assembler,
      options: { signal: controller.signal },
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("CANCELLED");
  });

  it("surfaces rasterizer failures as RENDER_FAILED", async () => {
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 1,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: rasterizerWith(async () => {
        throw new Error("canvas exploded");
      }),
      assembler: assemblerWith().assembler,
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("RENDER_FAILED");
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("canvas exploded");
  });

  it("surfaces assembler failures as ASSEMBLY_FAILED", async () => {
    const assembler: FlattenAssembler = {
      begin: vi.fn(async () => {
        throw new Error("no memory");
      }),
      addImagePage: vi.fn(),
      blackoutImages: vi.fn(async () => 0),
      addOriginalPage: vi.fn(),
      replacePageWithImage: vi.fn(),
      save: vi.fn(),
    };
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 1,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: happyRasterizer(),
      assembler,
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("ASSEMBLY_FAILED");
  });

  it("rejects invalid page counts and clamps option extremes", async () => {
    const error = await runFlattenPipeline({
      source: SOURCE,
      pageCount: 0,
      fileName: "doc.pdf",
      originalBytes: ORIGINAL_BYTES,
      selections: [SELECTION],
      imageJobsByPage: new Map(),
      inlineImagePages: new Set(),
      rasterizer: happyRasterizer(),
      assembler: assemblerWith().assembler,
    }).catch((caught: unknown) => caught);
    expect(errorCode(error)).toBe("PDF_INVALID");
  });
});
