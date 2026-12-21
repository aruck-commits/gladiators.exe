/**
 * Default PDF assembler built on pdf-lib (MIT). Assembles a brand-new PDF
 * whose pages are flattened JPEG images; nothing from the source document's
 * object graph is carried over.
 */

import type { FlattenAssembler } from "./flatten";
import { RedactPdfError } from "./types";
import type { PDFDocument } from "pdf-lib";

const PRODUCER_LABEL = "DPRIV local redaction (pdf-lib)";

function assemblyFailed(error: unknown, message: string): RedactPdfError {
  if (error instanceof RedactPdfError) return error;
  return new RedactPdfError(
    "ASSEMBLY_FAILED",
    `${message}: ${error instanceof Error ? error.message : "unknown error"}`
  );
}

export function createPdfAssembler(): FlattenAssembler {
  let document: PDFDocument | null = null;

  return {
    async begin(title: string): Promise<void> {
      try {
        const { PDFDocument } = await import("pdf-lib");
        const created = await PDFDocument.create();
        created.setTitle(title);
        created.setProducer(PRODUCER_LABEL);
        created.setCreator(PRODUCER_LABEL);
        document = created;
      } catch (error) {
        document = null;
        throw assemblyFailed(error, "The redacted PDF could not be initialized");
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
      }
    },
  };
}
