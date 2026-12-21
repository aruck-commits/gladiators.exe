/**
 * Thin browser wrappers around canvas and pdf.js rendering. Everything here
 * touches the DOM; the pure pipeline in flatten.ts never does.
 */

import type { FlattenRasterizer, RasterizedPage } from "./flatten";
import { RedactPdfError, type RasterizablePage, type RegionRect } from "./types";

function renderingFailed(error: unknown): RedactPdfError {
  if (error instanceof RedactPdfError) return error;
  return new RedactPdfError(
    "RENDER_FAILED",
    `A page could not be rasterized: ${error instanceof Error ? error.message : "unknown error"}`
  );
}

function asCanvas(surface: unknown): HTMLCanvasElement {
  if (typeof HTMLCanvasElement === "undefined" || !(surface instanceof HTMLCanvasElement)) {
    throw new RedactPdfError("RENDER_FAILED", "The rasterized page surface was unavailable.");
  }
  return surface;
}

function require2dContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new RedactPdfError("RENDER_FAILED", "This browser could not create a PDF rendering surface.");
  }
  return context;
}

/** Browser rasterizer: pdf.js render → solid black fills → JPEG bytes. */
export function createBrowserRasterizer(): FlattenRasterizer {
  return {
    async renderPage(source, pageNumber, scale): Promise<RasterizedPage> {
      try {
        const page = await source.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const width = Math.max(1, Math.ceil(viewport.width));
        const height = Math.max(1, Math.ceil(viewport.height));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = require2dContext(canvas);
        // Fill white first so pages without a background are not transparent-black.
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);
        await page.render({ canvas, canvasContext: context, viewport });
        return { canvas, width, height };
      } catch (error) {
        throw renderingFailed(error);
      }
    },

    fillRects(surface, rects: RegionRect[]): void {
      try {
        const canvas = asCanvas(surface);
        const context = require2dContext(canvas);
        context.fillStyle = "#000000";
        for (const rect of rects) {
          if (rect.width <= 0 || rect.height <= 0) continue;
          context.fillRect(rect.x, rect.y, rect.width, rect.height);
        }
      } catch (error) {
        throw renderingFailed(error);
      }
    },

    async encodeJpeg(surface, quality) {
      try {
        const canvas = asCanvas(surface);
        const blob = await new Promise<Blob | null>((resolve) => {
          try {
            canvas.toBlob(resolve, "image/jpeg", quality);
          } catch {
            resolve(null);
          }
        });
        if (!blob) {
          throw new RedactPdfError("RENDER_FAILED", "A redacted page could not be encoded as an image.");
        }
        return {
          bytes: new Uint8Array(await blob.arrayBuffer()),
          width: canvas.width,
          height: canvas.height,
        };
      } catch (error) {
        throw renderingFailed(error);
      }
    },

    releasePage(surface): void {
      try {
        const canvas = surface as HTMLCanvasElement;
        canvas.width = 0;
        canvas.height = 0;
      } catch {
        // Cleanup only; nothing to surface.
      }
    },
  };
}

/** Render a small local thumbnail (data URL) for one page, or null on failure. */
export async function renderPageThumbnail(
  page: RasterizablePage,
  maxWidth = 168
): Promise<string | null> {
  const base = page.getViewport({ scale: 1 });
  if (!Number.isFinite(base.width) || base.width <= 0) return null;
  const scale = Math.min(2, maxWidth / base.width);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const context = canvas.getContext("2d");
  if (!context) return null;
  try {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport });
    return canvas.toDataURL("image/jpeg", 0.55);
  } catch {
    // Thumbnails are best-effort; the large preview will surface real errors.
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
