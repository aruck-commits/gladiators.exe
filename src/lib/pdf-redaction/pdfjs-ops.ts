import { OPS } from "pdfjs-dist";
import type { ImageOpCodes } from "./types";

/**
 * The pdf.js operator codes the region detector listens for. Kept in a
 * separate runtime module so the pure region math never has to import pdf.js.
 */
export const PDFJS_IMAGE_OP_CODES: ImageOpCodes = {
  transform: OPS.transform,
  save: OPS.save,
  restore: OPS.restore,
  paintImageXObject: OPS.paintImageXObject,
  paintInlineImageXObject: OPS.paintInlineImageXObject,
  paintImageXObjectRepeat: OPS.paintImageXObjectRepeat,
  paintImageMaskXObject: OPS.paintImageMaskXObject,
};
