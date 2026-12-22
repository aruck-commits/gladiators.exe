/**
 * Pure region math for PDF image redaction.
 *
 * pdf.js operator lists place images with a current transformation matrix
 * (CTM). Images always map the unit square [0,1]² through the CTM in effect
 * when the paint operator runs. This module tracks save/restore/transform
 * operators over an operator list and derives each image's bounding box in
 * viewport coordinates (top-left origin, y down, PDF points at scale 1).
 *
 * Detection is intentionally a heuristic: it covers the common image paint
 * operators (image XObjects, inline images, repeated images and 1-bit image
 * masks, which CCITT/JBIG2 scanned pages use). Pattern fills and some nested
 * constructs are not detected. The UI must always tell users to review every
 * page before exporting.
 *
 * No DOM/canvas dependencies: everything here runs in Vitest/jsdom.
 */

import type {
  ImageOpCodes,
  PaintedImagePlacement,
  PdfOperatorList,
  RegionRect,
  ViewportSize,
} from "./types";

export type { PaintedImagePlacement };

/** A 6-element PDF transformation matrix [a b c d e f]. */
export type Matrix6 = [number, number, number, number, number, number];

export const IDENTITY_MATRIX: Matrix6 = [1, 0, 0, 1, 0, 0];

/** Minimum width/height in viewport points for a region to be kept. */
export const DEFAULT_MIN_REGION_SIZE = 10;

/** Safety cap so pathological operator lists cannot explode memory. */
export const MAX_REGIONS_PER_PAGE = 400;

/** Guard against unbalanced q/Q operators in damaged PDFs. */
const MAX_MATRIX_STACK_DEPTH = 64;

/** matrix × vector for a 2D affine transform. */
export function applyMatrix(
  matrix: Matrix6,
  x: number,
  y: number
): { x: number; y: number } {
  return {
    x: matrix[0] * x + matrix[2] * y + matrix[4],
    y: matrix[1] * x + matrix[3] * y + matrix[5],
  };
}

/** Compose two transforms: the result applies `b` first, then `a`. */
export function multiplyMatrices(a: Matrix6, b: Matrix6): Matrix6 {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

/**
 * Bounding box of the unit image square [0,1]² under `matrix`, in PDF user
 * space (origin bottom-left, y up).
 */
export function imageBoundingBox(matrix: Matrix6): RegionRect {
  const p1 = applyMatrix(matrix, 0, 0);
  const p2 = applyMatrix(matrix, 1, 0);
  const p3 = applyMatrix(matrix, 1, 1);
  const p4 = applyMatrix(matrix, 0, 1);
  const xs = [p1.x, p2.x, p3.x, p4.x];
  const ys = [p1.y, p2.y, p3.y, p4.y];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Convert a y-up PDF-space rect to viewport space (top-left origin, y down). */
export function toViewportRect(rect: RegionRect, viewport: ViewportSize): RegionRect {
  return {
    x: rect.x,
    y: viewport.height - rect.y - rect.height,
    width: rect.width,
    height: rect.height,
  };
}

/** Clip a rect to the viewport; returns null when nothing is left. */
export function clampToViewport(rect: RegionRect, viewport: ViewportSize): RegionRect | null {
  const x1 = Math.max(0, rect.x);
  const y1 = Math.max(0, rect.y);
  const x2 = Math.min(viewport.width, rect.x + rect.width);
  const y2 = Math.min(viewport.height, rect.y + rect.height);
  if (x2 - x1 <= 0 || y2 - y1 <= 0) return null;
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

export function rectsOverlap(a: RegionRect, b: RegionRect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/**
 * Greedy union-merge of overlapping rectangles. Rectangles that only touch
 * at an edge are not merged. Output is sorted by y, then x, for stability.
 */
export function mergeRects(rects: readonly RegionRect[]): RegionRect[] {
  const merged: RegionRect[] = [...rects];  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < merged.length && !changed; i += 1) {
      for (let j = i + 1; j < merged.length; j += 1) {
        const a = merged[i];
        const b = merged[j];
        if (!a || !b || !rectsOverlap(a, b)) continue;
        const x1 = Math.min(a.x, b.x);
        const y1 = Math.min(a.y, b.y);
        const x2 = Math.max(a.x + a.width, b.x + b.width);
        const y2 = Math.max(a.y + a.height, b.y + b.height);
        merged.splice(j, 1);
        merged[i] = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
        changed = true;
        break;
      }
    }
  }
  return merged.sort((a, b) => a.y - b.y || a.x - b.x);
}

function isUsableRect(rect: RegionRect): boolean {
  return (
    Number.isFinite(rect.x) &&
    Number.isFinite(rect.y) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    rect.width > 0 &&
    rect.height > 0
  );
}

export interface RegionDetectionOptions {
  /** Minimum width and height in viewport points. Default 10. */
  minSize?: number;
}

function walkImagePlacements(
  ops: PdfOperatorList,
  codes: ImageOpCodes,
  onPlacement: (placement: PaintedImagePlacement) => void,
  cap: number
): void {
  let matrix: Matrix6 = [...IDENTITY_MATRIX] as Matrix6;
  const stack: Matrix6[] = [];
  let count = 0;

  for (let i = 0; i < ops.fnArray.length && count < cap; i += 1) {
    const fn = ops.fnArray[i];
    const rawArgs = ops.argsArray[i];
    const opArgs: unknown[] = Array.isArray(rawArgs) ? rawArgs : [];

    if (fn === codes.transform) {
      const values = opArgs.slice(0, 6);
      if (
        values.length === 6 &&
        values.every((value) => typeof value === "number" && Number.isFinite(value))
      ) {
        matrix = multiplyMatrices(matrix, values as unknown as Matrix6);
      }
    } else if (fn === codes.save) {
      if (stack.length < MAX_MATRIX_STACK_DEPTH) stack.push([...matrix] as Matrix6);
    } else if (fn === codes.restore) {
      matrix = stack.pop() ?? matrix;
    } else if (
      fn === codes.paintImageXObject ||
      fn === codes.paintInlineImageXObject ||
      fn === codes.paintImageXObjectRepeat ||
      fn === codes.paintImageMaskXObject
    ) {
      const inline = fn === codes.paintInlineImageXObject;
      const rawName = opArgs[0];
      const name = typeof rawName === "string" ? rawName : null;
      onPlacement({
        rect: imageBoundingBox(matrix),
        name,
        inline,
        matrix: [...matrix],
      });
      count += 1;
    }
  }
}

/**
 * Extract image bounding boxes from a pdf.js operator list.
 * `(ops, viewport, codes) => Region[]` — pure and jsdom-safe.
 */
export function extractImageRegions(
  ops: PdfOperatorList,
  viewport: ViewportSize,
  codes: ImageOpCodes,
  options: RegionDetectionOptions = {}
): RegionRect[] {
  const minSize = options.minSize ?? DEFAULT_MIN_REGION_SIZE;
  if (
    !Number.isFinite(viewport.width) ||
    !Number.isFinite(viewport.height) ||
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    !Array.isArray(ops.fnArray) ||
    !Array.isArray(ops.argsArray)
  ) {
    return [];
  }

  const pdfRects: RegionRect[] = [];
  walkImagePlacements(ops, codes, (placement) => {
    if (isUsableRect(placement.rect)) pdfRects.push(placement.rect);
  }, MAX_REGIONS_PER_PAGE);

  return mergeRects(
    pdfRects
      .map((rect) => toViewportRect(rect, viewport))
      .map((rect) => clampToViewport(rect, viewport))
      .filter((rect): rect is RegionRect => rect !== null)
      .filter((rect) => rect.width >= minSize && rect.height >= minSize)
  );
}

/**
 * Map a PDF-user-space rect (bottom-left origin) into an image's own pixel
 * space, for precise (crop-style) blackouts. The image's unit square [0,1]²
 * maps through `matrix` into PDF space; we invert it, take the rect's corner
 * bbox in unit space, and round OUTWARD in pixels so no sliver of the
 * original pixels remains inside the redaction.
 * Returns null when the matrix is degenerate or the rect falls entirely
 * outside the image.
 */
export function mapPdfRectToImagePixels(
  rect: RegionRect,
  matrix: readonly number[],
  imageWidth: number,
  imageHeight: number
): RegionRect | null {
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth < 1 || imageHeight < 1) {
    return null;
  }
  if (matrix.length !== 6 || matrix.some((value) => !Number.isFinite(value))) {
    return null;
  }
  const [a, b, c, d, e, f] = matrix;
  const det = a * d - b * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const invert = (x: number, y: number): { u: number; v: number } => {
    const dx = x - e;
    const dy = y - f;
    return { u: (d * dx - c * dy) / det, v: (-b * dx + a * dy) / det };
  };

  const corners: Array<[number, number]> = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x, rect.y + rect.height],
    [rect.x + rect.width, rect.y + rect.height],
  ];
  const us: number[] = [];
  const vs: number[] = [];
  for (const [x, y] of corners) {
    const { u, v } = invert(x, y);
    us.push(u);
    vs.push(v);
  }
  const u0 = Math.min(...us);
  const u1 = Math.max(...us);
  const v0 = Math.min(...vs);
  const v1 = Math.max(...vs);

  // Image row 0 is the TOP of the image, which corresponds to v = 1.
  const px0 = Math.max(0, Math.floor(u0 * imageWidth));
  const px1 = Math.min(imageWidth, Math.ceil(u1 * imageWidth));
  const py0 = Math.max(0, Math.floor((1 - v1) * imageHeight));
  const py1 = Math.min(imageHeight, Math.ceil((1 - v0) * imageHeight));
  const width = px1 - px0;
  const height = py1 - py0;
  if (width <= 0 || height <= 0) return null;
  return { x: px0, y: py0, width, height };
}
/**
 * Per-paint-op image placements with their XObject names, for mapping
 * selected regions back to the image objects that must be replaced. Unmerged
 * and unclipped except to the viewport; pure and jsdom-safe.
 */
export function collectPaintedImageObjects(
  ops: PdfOperatorList,
  viewport: ViewportSize,
  codes: ImageOpCodes
): PaintedImagePlacement[] {
  if (
    !Number.isFinite(viewport.width) ||
    !Number.isFinite(viewport.height) ||
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    !Array.isArray(ops.fnArray) ||
    !Array.isArray(ops.argsArray)
  ) {
    return [];
  }
  const placements: PaintedImagePlacement[] = [];
  walkImagePlacements(ops, codes, (placement) => {
    if (!isUsableRect(placement.rect)) return;
    const clamped = clampToViewport(placement.rect, viewport);
    if (clamped) placements.push({ ...placement, rect: clamped });
  }, MAX_REGIONS_PER_PAGE * 4);
  return placements;
}
