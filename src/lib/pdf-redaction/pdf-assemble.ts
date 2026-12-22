/**
 * Default PDF assembler built on pdf-lib (MIT).
 *
 * Mixed strategy support:
 * - flattened pages: a brand-new PDF page containing only the rasterized JPEG;
 * - blackout/keep pages: the ORIGINAL page is copied, so its text layer stays
 *   selectable. Before copying, selected image XObjects are replaced with
 *   opaque black streams of the same dimensions (see image-blackout.ts).
 *
 * Nothing survives for flattened pages; copied pages keep their vector and
 * text content by design (that is the point of the blackout strategy).
 */

import { buildBlackImageBytes } from "./image-blackout";
import { mapPdfRectToImagePixels } from "./regions";
import type { FlattenAssembler } from "./flatten";
import { RedactPdfError, type ImageBlackoutJob, type RegionRect } from "./types";
import type { PDFDict, PDFDocument, PDFObject, PDFRawStream } from "pdf-lib";

const PRODUCER_LABEL = "DPRIV local redaction (pdf-lib)";

/** Browser hook for precise (crop-style) JPEG edits; injected by the caller. */
export type ImageRegionEditor = (
  imageBytes: Uint8Array,
  rects: RegionRect[],
  quality: number
) => Promise<Uint8Array>;

function assemblyFailed(error: unknown, message: string): RedactPdfError {
  if (error instanceof RedactPdfError) return error;
  return new RedactPdfError(
    "ASSEMBLY_FAILED",
    `${message}: ${error instanceof Error ? error.message : "unknown error"}`
  );
}

export function createPdfAssembler(editImage?: ImageRegionEditor): FlattenAssembler {
  let document: PDFDocument | null = null;
  let original: PDFDocument | null = null;

  return {
    async begin(title: string, originalBytes: Uint8Array | null): Promise<void> {
      try {
        const { PDFDocument } = await import("pdf-lib");
        const created = await PDFDocument.create();
        created.setTitle(title);
        created.setProducer(PRODUCER_LABEL);
        created.setCreator(PRODUCER_LABEL);
        document = created;
        if (originalBytes === null) {
          // Flatten-only fallback: no original page is ever copied.
          original = null;
          return;
        }
        // Strict load: encrypted or otherwise unreadable originals abort the
        // mixed pipeline here so the caller can fall back to full flattening.
        original = await PDFDocument.load(originalBytes, {
          ignoreEncryption: false,
          throwOnInvalidObject: false,
        });
      } catch (error) {
        document = null;
        original = null;
        throw assemblyFailed(error, "The original PDF could not be opened for page copying");
      }
    },

    async addImagePage(width, height, jpeg): Promise<void> {
      if (!document) {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      try {
        const image = await document.embedJpg(jpeg.bytes);
        const page = document.addPage([width, height]);
        page.drawImage(image, { x: 0, y: 0, width, height });
      } catch (error) {
        throw assemblyFailed(error, "A redacted page image could not be embedded");
      }
    },

    async addOriginalPage(pageIndex: number): Promise<void> {
      if (!document || !original) {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      try {
        const pageCount = original.getPageCount();
        if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pageCount) {
          throw new RedactPdfError("ASSEMBLY_FAILED", "The page index is out of range.");
        }
        const [copied] = await document.copyPages(original, [pageIndex]);
        document.addPage(copied);
      } catch (error) {
        throw assemblyFailed(error, "The original page could not be copied");
      }
    },

    async blackoutImages(pageIndex: number, jobs: readonly ImageBlackoutJob[]): Promise<number> {
      if (!document || !original) {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      if (!Array.isArray(jobs) || jobs.length === 0) {
        return 0;
      }
      try {
        const pdfLib = await import("pdf-lib");
        const { PDFDict, PDFName, PDFNumber, PDFRawStream } = pdfLib;
        const context = original.context;
        const pageCount = original.getPageCount();
        if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pageCount) {
          throw new RedactPdfError("ASSEMBLY_FAILED", "The page index is out of range.");
        }

        // Walk the page dictionary up to the Pages tree to find Resources
        // (they may be inherited rather than set on the page itself).
        let pageDict: PDFDict | null = context.lookup(
          original.getPage(pageIndex).ref
        ) as PDFDict | null;
        let resources: PDFDict | null = null;
        for (let depth = 0; pageDict && depth < 64; depth += 1) {
          const own = pageDict.get(PDFName.of("Resources"));
          if (own) {
            const resolved = context.lookup(own);
            if (resolved instanceof PDFDict) {
              resources = resolved;
              break;
            }
          }
          const parent = pageDict.get(PDFName.of("Parent"));
          pageDict = parent ? (context.lookup(parent) as PDFDict | null) : null;
        }
        if (!resources) return 0;
        const xobjects = resources.get(PDFName.of("XObject"));
        const xobjectsDict = xobjects ? context.lookup(xobjects) : null;
        if (!(xobjectsDict instanceof PDFDict)) return 0;

        const readName = (dict: PDFDict, key: string): string | undefined => {
          const entry = dict.get(PDFName.of(key));
          return entry && typeof (entry as unknown as { asString?: unknown }).asString === "function"
            ? (entry as unknown as { asString(): string }).asString()
            : undefined;
        };
        const readNumber = (dict: PDFDict, key: string): number | undefined => {
          const entry = dict.get(PDFName.of(key));
          return entry && typeof (entry as unknown as { asNumber?: unknown }).asNumber === "function"
            ? (entry as unknown as { asNumber(): number }).asNumber()
            : undefined;
        };

        // Phase 1 — read and prepare every replacement in memory. Nothing is
        // assigned until ALL jobs are ready, so a single failure leaves the
        // page untouched and the caller falls back to full flattening.
        const prepared: Array<{ ref: PDFObject; stream: PDFRawStream }> = [];
        for (const job of jobs) {
          if (!job || typeof job.name !== "string" || !Array.isArray(job.matrix) || job.matrix.length !== 6) {
            return 0;
          }
          const value = xobjectsDict.get(PDFName.of(job.name));
          if (!value) return 0;
          const stream = context.lookup(value);
          if (!(stream instanceof PDFRawStream)) return 0;
          const dict = stream.dict;
          if (dict.get(PDFName.of("ImageMask"))) return 0; // stencil masks cannot be edited safely
          const width = readNumber(dict, "Width");
          const height = readNumber(dict, "Height");
          const bits = readNumber(dict, "BitsPerComponent") ?? 8;
          const colorSpace = readName(dict, "ColorSpace");
          if (
            typeof width !== "number" || typeof height !== "number" ||
            !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
            bits !== 8 ||
            (colorSpace !== "DeviceRGB" && colorSpace !== "DeviceGray" && colorSpace !== "DeviceCMYK")
          ) {
            return 0;
          }
          const filter = readName(dict, "Filter");
          const rawContents = (stream as unknown as { contents?: Uint8Array }).contents;
          const jpegBytes = rawContents instanceof Uint8Array ? rawContents : null;

          let replacementBytes: Uint8Array;
          let replacementColorSpace: "DeviceRGB" | "DeviceGray" | "DeviceCMYK" = colorSpace;
          let useDct = false;
          if (filter === "DCTDecode" && jpegBytes && editImage) {
            // Precise (crop-style) edit: black out only the selected area.
            const rects: RegionRect[] = [];
            for (const pdfRect of job.pdfRects) {
              const mapped = mapPdfRectToImagePixels(pdfRect, job.matrix, width, height);
              if (mapped) rects.push(mapped);
            }
            if (rects.length === 0) return 0;
            try {
              replacementBytes = await editImage(jpegBytes, rects, 0.85);
              replacementColorSpace = "DeviceRGB"; // canvas JPEG re-encode is RGB
              useDct = true;
            } catch {
              replacementBytes = buildBlackImageBytes(width, height, colorSpace, 8);
            }
          } else {
            // Whole-object blackout fallback for non-JPEG encodings.
            replacementBytes = buildBlackImageBytes(width, height, colorSpace, 8);
          }

          const newDict = PDFDict.withContext(context);
          newDict.set(PDFName.of("Subtype"), PDFName.of("Image"));
          newDict.set(PDFName.of("Width"), PDFNumber.of(width));
          newDict.set(PDFName.of("Height"), PDFNumber.of(height));
          newDict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
          newDict.set(PDFName.of("ColorSpace"), PDFName.of(replacementColorSpace));
          if (useDct) {
            newDict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
          }
          newDict.set(PDFName.of("Length"), PDFNumber.of(replacementBytes.length));
          prepared.push({ ref: value, stream: PDFRawStream.of(newDict, replacementBytes) });
        }

          // Phase 2 — assign everything.
        for (const item of prepared) {
          if (item.ref instanceof pdfLib.PDFRef) {
            context.assign(item.ref, item.stream);
          } else {
            // Direct (non-reference) objects are rare; replace in the dict.
            for (const [key, val] of xobjectsDict.entries()) {
              if (val === item.ref) {
                xobjectsDict.set(key, item.stream);
                break;
              }
            }
          }
        }
        return prepared.length;
      } catch (error) {
        if (error instanceof RedactPdfError) throw error;
        // Any structural surprise (damaged resources, odd references) makes the
        // caller fall back to flattening — never a partial redaction.
        throw assemblyFailed(error, "Image objects could not be blacked out in place");
      }
    },

    async save(): Promise<Uint8Array> {
      if (!document) {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      try {
        return await document.save({ useObjectStreams: false });
      } catch (error) {
        throw assemblyFailed(error, "The redacted PDF could not be written");
      } finally {
        document = null;
        original = null;
      }
    },
  };
}
