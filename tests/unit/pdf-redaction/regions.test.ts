import { describe, expect, it } from "vitest";
import {
  applyMatrix,
  clampToViewport,
  extractImageRegions,
  IDENTITY_MATRIX,
  imageBoundingBox,
  mergeRects,
  multiplyMatrices,
  rectsOverlap,
  toViewportRect,
  type Matrix6,
} from "@/lib/pdf-redaction/regions";
import type { ImageOpCodes, PdfOperatorList, RegionRect, ViewportSize } from "@/lib/pdf-redaction";

/**
 * Real pdf.js 6.x operator code values (verified against the installed
 * package) so tests double as a regression guard on the mapping.
 */
const CODES: ImageOpCodes = {
  transform: 12,
  save: 10,
  restore: 11,
  paintImageXObject: 85,
  paintInlineImageXObject: 86,
  paintImageXObjectRepeat: 88,
  paintImageMaskXObject: 83,
};

const VIEWPORT: ViewportSize = { width: 612, height: 792 };

function ops(fnArray: number[], argsArray: unknown[]): PdfOperatorList {
  return { fnArray, argsArray };
}

function cm(a: number, b: number, c: number, d: number, e: number, f: number): [number[], unknown[]] {
  return [[CODES.transform], [[a, b, c, d, e, f]]];
}

function expectRectClose(actual: RegionRect, expected: RegionRect, epsilon = 1e-9): void {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(epsilon);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(epsilon);
  expect(Math.abs(actual.width - expected.width)).toBeLessThanOrEqual(epsilon);
  expect(Math.abs(actual.height - expected.height)).toBeLessThanOrEqual(epsilon);
}

describe("matrix helpers", () => {
  it("applies an identity matrix unchanged", () => {
    expect(applyMatrix(IDENTITY_MATRIX, 3, 4)).toEqual({ x: 3, y: 4 });
  });

  it("applies translation and scaling", () => {
    const point = applyMatrix([2, 0, 0, 3, 10, 20], 1, 1);
    expect(point).toEqual({ x: 12, y: 23 });
  });

  it("composes transforms in content-stream order", () => {
    // Content stream: translate cm, then scale cm → point = S(T(p)).
    const translate: Matrix6 = [1, 0, 0, 1, 5, 7];
    const scale: Matrix6 = [2, 0, 0, 2, 0, 0];
    const composed = multiplyMatrices(scale, translate);
    const point = applyMatrix(composed, 1, 1);
    expect(point).toEqual({ x: 12, y: 16 });
  });
});

describe("image bounding boxes from the CTM", () => {
  it("returns the unit square for an identity matrix", () => {
    expectRectClose(imageBoundingBox(IDENTITY_MATRIX), { x: 0, y: 0, width: 1, height: 1 });
  });

  it("maps the unit square through scale and translation", () => {
    // 100×50 image drawn at PDF point (72, 720), y up.
    const rect = imageBoundingBox([100, 0, 0, 50, 72, 720]);
    expectRectClose(rect, { x: 72, y: 720, width: 100, height: 50 });
  });

  it("handles rotated (skewed) matrices via corner hull", () => {
    // 90° rotation: bbox of the unit square is still unit-sized but flipped.
    const rect = imageBoundingBox([0, 1, -1, 0, 10, 20]);
    expectRectClose(rect, { x: 9, y: 20, width: 1, height: 1 });
  });

  it("converts y-up PDF rects to y-down viewport rects", () => {
    const pdfRect: RegionRect = { x: 72, y: 720, width: 100, height: 50 };
    expectRectClose(toViewportRect(pdfRect, VIEWPORT), {
      x: 72,
      y: 792 - 770,
      width: 100,
      height: 50,
    });
  });

  it("clamps rects that hang off the viewport and drops fully-outside rects", () => {
    expectRectClose(clampToViewport({ x: -10, y: -10, width: 50, height: 50 }, VIEWPORT)!, {
      x: 0,
      y: 0,
      width: 40,
      height: 40,
    });
    expect(clampToViewport({ x: 700, y: 900, width: 50, height: 50 }, VIEWPORT)).toBeNull();
    expect(clampToViewport({ x: 10, y: 10, width: 0, height: 5 }, VIEWPORT)).toBeNull();
  });

  it("detects overlaps", () => {
    expect(rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBe(false);
  });
});

describe("mergeRects", () => {
  it("merges overlapping rects into their union", () => {
    const merged = mergeRects([
      { x: 0, y: 0, width: 100, height: 50 },
      { x: 50, y: 25, width: 100, height: 50 },
    ]);
    expect(merged).toEqual([{ x: 0, y: 0, width: 150, height: 75 }]);
  });

  it("keeps edge-touching rects separate", () => {
    const merged = mergeRects([
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 10, y: 0, width: 10, height: 10 },
    ]);
    expect(merged).toHaveLength(2);
  });

  it("merges chains of overlaps and is stable on repetition", () => {
    const input = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 8, y: 2, width: 10, height: 10 },
      { x: 16, y: 4, width: 10, height: 10 },
    ];
    const merged = mergeRects(input);
    expect(merged).toEqual([{ x: 0, y: 0, width: 26, height: 14 }]);
    expect(mergeRects(merged)).toEqual(merged);
  });

  it("returns an empty array for empty input", () => {
    expect(mergeRects([])).toEqual([]);
  });
});

describe("extractImageRegions", () => {
  it("computes a viewport-space bbox from a transform + paint pair", () => {
    const [fns, args] = cm(100, 0, 0, 50, 72, 720);
    const regions = extractImageRegions(
      ops([...fns, CODES.paintImageXObject], [...args, ["img-1"]]),
      VIEWPORT,
      CODES
    );
    expect(regions).toEqual([{ x: 72, y: 22, width: 100, height: 50 }]);
  });

  it("tracks save/restore nesting", () => {
    // Outer cm scales ×100; inner save/cm(×3 at 2,3)/paint/restore must not
    // leak ×3 out. The two images are placed apart so no merging applies.
    const list = ops(
      [
        CODES.transform,
        CODES.save,
        CODES.transform,
        CODES.paintInlineImageXObject,
        CODES.restore,
        CODES.paintImageMaskXObject,
      ],
      [
        [100, 0, 0, 100, 0, 0],
        [],
        [3, 0, 0, 3, 2, 3],
        ["inline"],
        [],
        ["mask"],
      ]
    );
    const regions = extractImageRegions(list, VIEWPORT, CODES);
    // Inner paint: composed matrix is ×300 scale at (200,300) → bbox
    // (200,300)-(500,600) → viewport y = 792-600. Outer paint: 100×100
    // at (0,0) → viewport y = 792-100.
    expect(regions).toEqual([
      { x: 200, y: 192, width: 300, height: 300 },
      { x: 0, y: 692, width: 100, height: 100 },
    ]);
  });

  it("applies cumulative transforms before a paint", () => {
    const list = ops(
      [CODES.transform, CODES.transform, CODES.paintImageXObject],
      [
        [2, 0, 0, 2, 0, 0],
        [5, 0, 0, 5, 0, 0],
        ["img"],
      ]
    );
    const regions = extractImageRegions(list, VIEWPORT, CODES);
    // 10×10 image at origin, viewport y = 792 - 10.
    expect(regions).toEqual([{ x: 0, y: 782, width: 10, height: 10 }]);
  });

  it("filters sub-minimum regions", () => {
    const list = ops(
      [CODES.transform, CODES.transform, CODES.paintImageXObject],
      [
        [2, 0, 0, 2, 0, 0],
        [5, 0, 0, 5, 0, 0],
        ["img"],
      ]
    );
    expect(extractImageRegions(list, VIEWPORT, CODES, { minSize: 11 })).toEqual([]);
  });

  it("merges overlapping detected images", () => {
    const list = ops(
      [
        CODES.transform,
        CODES.paintImageXObject,
        CODES.paintImageXObject,
      ],
      [
        [100, 0, 0, 100, 0, 0],
        ["a"],
        ["b"],
      ]
    );
    const regions = extractImageRegions(list, VIEWPORT, CODES);
    expect(regions).toEqual([{ x: 0, y: 692, width: 100, height: 100 }]);
  });

  it("drops regions completely outside the viewport", () => {
    const list = ops(
      [CODES.transform, CODES.paintImageXObject],
      [[100, 0, 0, 100, 5000, 5000], ["off"]]
    );
    expect(extractImageRegions(list, VIEWPORT, CODES)).toEqual([]);
  });

  it("ignores malformed transform arguments", () => {
    const list = ops(
      [CODES.transform, CODES.paintImageXObject],
      [["garbage"], ["img"]]
    );
    // Falls back to identity: unit square, below min size → dropped.
    expect(extractImageRegions(list, VIEWPORT, CODES)).toEqual([]);
  });

  it("returns an empty array for degenerate viewports or malformed lists", () => {
    expect(extractImageRegions(ops([], []), { width: 0, height: 0 }, CODES)).toEqual([]);
    expect(extractImageRegions(ops([], []), { width: NaN, height: 100 }, CODES)).toEqual([]);
    expect(
      extractImageRegions(
        { fnArray: undefined as unknown as number[], argsArray: undefined as unknown as unknown[] },
        VIEWPORT,
        CODES
      )
    ).toEqual([]);
  });

  it("tolerates short args arrays and huge save stacks", () => {
    const fnArray = Array.from({ length: 70 }, () => CODES.save);
    fnArray.push(CODES.restore, CODES.paintImageMaskXObject);
    const argsArray = fnArray.map(() => [] as unknown[]);
    const regions = extractImageRegions(ops(fnArray, argsArray), VIEWPORT, CODES);
    // Identity matrix unit square is below the default minimum size.
    expect(regions).toEqual([]);
  });

  it("caps the number of detected regions per page", () => {
    // Each image gets its own save/restore pair so translations stay absolute.
    const fnArray: number[] = [];
    const argsArray: unknown[] = [];
    for (let i = 0; i < 500; i += 1) {
      fnArray.push(CODES.save, CODES.transform, CODES.paintImageXObject, CODES.restore);
      argsArray.push([], [1, 0, 0, 1, i * 2, 0], [`img-${i}`], []);
    }
    const regions = extractImageRegions(
      ops(fnArray, argsArray),
      { width: 2000, height: 20 },
      CODES,
      { minSize: 0.5 }
    );
    expect(regions).toHaveLength(400);
  });
});
