/**
 * Default PDF assembler built on pdf-lib (MIT).
 *
 * MIXED mode (original bytes provided): the OUTPUT IS THE ORIGINAL document
 * loaded in place. Pages are never copied or reordered:
 * - blackout/keep pages: only the selected image XObject streams are
 *   replaced — every text object stays byte-for-byte identical, so text
 *   remains selectable and searchable.
 * - flatten pages: the page's content stream is REPLACED by one that draws
 *   the rasterized JPEG full-bleed, and its old content stream + old image
 *   objects are overwritten with empty streams so the original data is
 *   destroyed, not merely unreferenced.
 *
 * FLATTEN-ONLY mode (originalBytes null, fallback): builds a brand-new PDF
 * whose pages are the rasterized JPEGs (nothing from the source survives).
 */

import { buildBlackImageBytes } from "./image-blackout";
import { mapPdfRectToImagePixels } from "./regions";
import type { FlattenAssembler } from "./flatten";
import { RedactPdfError, type ImageBlackoutJob, type RegionRect } from "./types";
import type { PDFDict, PDFDocument, PDFName, PDFObject, PDFRawStream } from "pdf-lib";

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
  let mode: "mixed" | "flattenonly" | null = null;
  let out: PDFDocument | null = null;

  return {
    async begin(title: string, originalBytes: Uint8Array | null): Promise<void> {
      try {
        const { PDFDocument } = await import("pdf-lib");
        if (originalBytes === null) {
          const created = await PDFDocument.create();
          created.setTitle(title);
          created.setProducer(PRODUCER_LABEL);
          created.setCreator(PRODUCER_LABEL);
          out = created;
          mode = "flattenonly";
          return;
        }
        // Strict load: the output IS the original document, edited in place.
        // Encrypted or unreadable files abort here so the caller can fall
        // back to the guaranteed flatten-only export.
        out = await PDFDocument.load(originalBytes, {
          ignoreEncryption: false,
          throwOnInvalidObject: false,
        });
        out.setTitle(title);
        out.setProducer(PRODUCER_LABEL);
        mode = "mixed";
      } catch (error) {
        out = null;
        mode = null;
        throw assemblyFailed(error, "The original PDF could not be opened for in-place editing");
      }
    },

    async addImagePage(width, height, jpeg): Promise<void> {
      if (!out || mode !== "flattenonly") {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      try {
        const image = await out.embedJpg(jpeg.bytes);
        const page = out.addPage([width, height]);
        page.drawImage(image, { x: 0, y: 0, width, height });
      } catch (error) {
        throw assemblyFailed(error, "A redacted page image could not be embedded");
      }
    },

    async blackoutImages(pageIndex: number, jobs: readonly ImageBlackoutJob[]): Promise<number> {
      if (!out || mode !== "mixed") {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      if (!Array.isArray(jobs) || jobs.length === 0) {
        return 0;
      }
      try {
        const pdfLib = await import("pdf-lib");
        const { PDFDict, PDFName, PDFNumber, PDFRawStream } = pdfLib;
        const context = out.context;
        const pageCount = out.getPageCount();
        if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pageCount) {
          throw new RedactPdfError("ASSEMBLY_FAILED", "The page index is out of range.");
        }

        // Walk the page dictionary up to the Pages tree to find Resources
        // (they may be inherited rather than set on the page itself).
        let pageDict: PDFDict | null = context.lookup(
          out.getPage(pageIndex).ref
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
        // Any structural surprise makes the caller fall back to flattening —
        // never a partial redaction.
        throw assemblyFailed(error, "Image objects could not be blacked out in place");
      }
    },

    /**
     * MIXED mode: replace one original page's content with the rasterized
     * JPEG, destroying its old content stream and image objects so nothing
     * recoverable remains. The page keeps its size and position in order.
     */
    async replacePageWithImage(pageIndex, width, height, jpeg): Promise<void> {
      if (!out || mode !== "mixed") {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      try {
        const pdfLib = await import("pdf-lib");
        const { PDFDict, PDFName, PDFNumber, PDFRawStream } = pdfLib;
        const context = out.context;
        const pageCount = out.getPageCount();
        if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pageCount) {
          throw new RedactPdfError("ASSEMBLY_FAILED", "The page index is out of range.");
        }
        const page = out.getPage(pageIndex);
        const pageNode = page.node;
        const { width: pw, height: ph } = page.getSize();

        // 1. Destroy the old content stream(s): overwrite each referenced
        //    stream object with an empty stream so the original text/pixels
        //    cannot be recovered from the file.
        const oldContents = pageNode.get(PDFName.of("Contents"));
        if (oldContents) {
          const resolved: PDFObject[] = [];
          const asArray = context.lookup(oldContents);
          if (asArray instanceof pdfLib.PDFArray) {
            for (let i = 0; i < asArray.size(); i += 1) {
              resolved.push(asArray.get(i));
            }
          } else {
            resolved.push(oldContents);
          }
          const emptyDict = PDFDict.withContext(context);
          emptyDict.set(PDFName.of("Length"), PDFNumber.of(0));
          const emptyStream = PDFRawStream.of(emptyDict, new Uint8Array(0));
          for (const ref of resolved) {
            if (ref instanceof pdfLib.PDFRef) {
              context.assign(ref, emptyStream);
            }
          }
        }

        // 2. Destroy the old image XObjects of this page as well.
        const oldResources = pageNode.get(PDFName.of("Resources"));
        const oldResourcesDict = oldResources ? context.lookup(oldResources) : null;
        if (oldResourcesDict instanceof PDFDict) {
          const oldXobjects = oldResourcesDict.get(PDFName.of("XObject"));
          const oldXobjectsDict = oldXobjects ? context.lookup(oldXobjects) : null;
          if (oldXobjectsDict instanceof PDFDict) {
            const emptyDict = PDFDict.withContext(context);
            emptyDict.set(PDFName.of("Length"), PDFNumber.of(0));
            const emptyStream = PDFRawStream.of(emptyDict, new Uint8Array(0));
            for (const [, value] of oldXobjectsDict.entries()) {
              if (value instanceof pdfLib.PDFRef) {
                context.assign(value, emptyStream);
              }
            }
          }
        }

        // 3. Build the replacement image stream (DCTDecode JPEG).
        const imgDict = PDFDict.withContext(context);
        imgDict.set(PDFName.of("Subtype"), PDFName.of("Image"));
        imgDict.set(PDFName.of("Width"), PDFNumber.of(jpeg.width));
        imgDict.set(PDFName.of("Height"), PDFNumber.of(jpeg.height));
        imgDict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
        imgDict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
        imgDict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
        imgDict.set(PDFName.of("Length"), PDFNumber.of(jpeg.bytes.length));
        const imageStream = PDFRawStream.of(imgDict, jpeg.bytes);
        const imageRef = context.register(imageStream);

        // 4. Fresh content stream: draw the image full-bleed.
        const content = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Dx0 Do\nQ\n`;
        const contentDict = PDFDict.withContext(context);
        contentDict.set(PDFName.of("Length"), PDFNumber.of(content.length));
        const contentStream = PDFRawStream.of(contentDict, new TextEncoder().encode(content));

        // 5. Fresh resources: only the replacement image is referenced.
        const xoDict = PDFDict.withContext(context);
        xoDict.set(PDFName.of("Dx0"), imageRef);
        const resDict = PDFDict.withContext(context);
        resDict.set(PDFName.of("XObject"), xoDict);

        pageNode.set(PDFName.of("Contents"), context.register(contentStream));
        pageNode.set(PDFName.of("Resources"), resDict);
      } catch (error) {
        if (error instanceof RedactPdfError) throw error;
        throw assemblyFailed(error, "A page could not be replaced with its redacted image");
      }
    },

    /** MIXED mode: the page already exists in place — nothing to append. */
    async addOriginalPage(_pageIndex: number): Promise<void> {
      if (!out || mode !== "mixed") {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      // Pages are never reordered in mixed mode; this is intentionally a no-op.
    },

    async save(): Promise<Uint8Array> {
      if (!out) {
        throw new RedactPdfError("ASSEMBLY_FAILED", "The export was not initialized.");
      }
      try {
        return await out.save({ useObjectStreams: false });
      } catch (error) {
        throw assemblyFailed(error, "The redacted PDF could not be written");
      } finally {
        out = null;
        mode = null;
      }
    },
  };
}
