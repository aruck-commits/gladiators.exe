// @vitest-environment node
/**
 * pdf-lib round-trip safety tests.
 *
 * The mixed redaction pipeline loads the ORIGINAL document with pdf-lib and
 * re-serializes it (`save({ useObjectStreams: false })`). These tests pin the
 * guarantee that a no-op load→save round-trip must not damage this class of
 * real-world PDFs (standard-font text + DCTDecode image), because a damaged
 * round-trip would blank the output even when only image bytes change.
 *
 * Built against a diagnosis of a real user file
 * (Web3_Mumbai_Revised_Invoice_Kleros_Arkiv.pdf): 1 page, non-embedded
 * Helvetica/Helvetica-Bold Type1 fonts, no image XObjects, 5312-byte content
 * stream with 43 text-showing operators.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import path from "node:path";
import { PDFDocument, PDFName, rgb, StandardFonts, type PDFRawStream } from "pdf-lib";

/** Deterministic 8×8 JPEG fixture (662 bytes), generated offline with PIL. */
const TINY_JPEG = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "fixtures", "tiny.jpg"))
);

const TEXT_MARKER = "CONFIDENTIAL INVOICE TOTAL AMOUNT 42.00";

/** Build a real invoice-like PDF: Helvetica text + a DCTDecode image object. */
async function buildInvoicePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const image = await doc.embedJpg(TINY_JPEG);
  const page = doc.addPage([612, 792]);
  page.drawText(TEXT_MARKER, { x: 56, y: 700, size: 14, font });
  page.drawText("Line two of body text", { x: 56, y: 660, size: 12, font: bold, color: rgb(0.1, 0.2, 0.4) });
  page.drawImage(image, { x: 100, y: 100, width: 120, height: 90 });
  return doc.save({ useObjectStreams: false });
}

async function extractText(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  try {
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    return content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
  } finally {
    await doc.cleanup?.();
  }
}

interface Inspection {
  fonts: string[];
  contentLength: number;
  textOperators: number;
  pageCount: number;
}

async function inspect(bytes: Uint8Array): Promise<Inspection> {
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: false,
    throwOnInvalidObject: false,
  });
  const page = doc.getPage(0);
  const context = doc.context;
  // pdf-lib's PDFObject union is narrow; these structural casts are confined
  // to this test's inspection helper and never touch production code.
  type DictLike = { get?(k: unknown): unknown; entries?(): Iterable<[unknown, unknown]> };
  type ArrayLike = { size(): number; get(i: number): unknown };
  let resources: unknown;
  const resValue = page.node.get(PDFName.of("Resources"));
  if (resValue) resources = context.lookup(resValue);
  const fonts: string[] = [];
  if (resources) {
    const fontDictValue = (resources as DictLike).get?.(PDFName.of("Font"));
    const fontDict = fontDictValue ? context.lookup(fontDictValue as Parameters<typeof context.lookup>[0]) : null;
    if (fontDict) {
      for (const [, value] of (fontDict as DictLike).entries?.() ?? []) {
        const font = context.lookup(value as Parameters<typeof context.lookup>[0]);
        const subtype = font ? String((font as DictLike).get?.(PDFName.of("Subtype")) ?? "") : "";
        fonts.push(subtype.toString());
      }
    }
  }
  // pdf-lib may write /Contents as an array of stream refs — resolve all.
  const contentParts: Uint8Array[] = [];
  const contentsValue = page.node.get(PDFName.of("Contents"));
  if (contentsValue) {
    const resolved = context.lookup(contentsValue);
    const parts =
      resolved && typeof (resolved as { size?: unknown }).size === "function"
        ? Array.from(
            { length: (resolved as unknown as ArrayLike).size() },
            (_, i) => context.lookup((resolved as unknown as ArrayLike).get(i) as Parameters<typeof context.lookup>[0])
          )
        : [resolved];
    for (const part of parts) {
      const raw = (part as { contents?: Uint8Array } | undefined)?.contents;
      if (!(raw instanceof Uint8Array)) continue;
      // pdf-lib exposes the stream's raw bytes; content streams are usually
      // /FlateDecode, so inflate before scanning for text operators. A part
      // that fails to inflate is used as-is (uncompressed stream).
      let contentBytes = raw;
      try {
        contentBytes = inflateSync(Buffer.from(raw));
      } catch {
        contentBytes = raw;
      }
      contentParts.push(new Uint8Array(contentBytes));
    }
  }
  const content = new Uint8Array(contentParts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of contentParts) {
    content.set(part, offset);
    offset += part.length;
  }
  const text =
    Array.from(content)
      .map((byte) => String.fromCharCode(byte))
      .join("")
      .match(/\bTj\b|\bTJ\b/g)?.length ?? 0;
  return {
    fonts,
    contentLength: content.length,
    textOperators: text,
    pageCount: doc.getPageCount(),
  };
}

describe("pdf-lib no-op round-trip safety", () => {
  it("builds the fixture with fonts, text operators and a DCTDecode image", async () => {
    const bytes = await buildInvoicePdf();
    const info = await inspect(bytes);
    expect(info.pageCount).toBe(1);
    expect(info.fonts).toEqual(["/Type1", "/Type1"]);
    expect(info.contentLength).toBeGreaterThan(50);
    expect(info.textOperators).toBeGreaterThan(0);
  });

  it("load → save (no changes) preserves fonts, content stream and text operators", async () => {
    const original = await buildInvoicePdf();
    const before = await inspect(original);

    const doc = await PDFDocument.load(original, {
      ignoreEncryption: false,
      throwOnInvalidObject: false,
    });
    const roundtripped = await doc.save({ useObjectStreams: false });
    const after = await inspect(roundtripped);

    expect(after.pageCount).toBe(before.pageCount);
    expect(after.fonts).toEqual(before.fonts);
    expect(after.contentLength).toBe(before.contentLength);
    expect(after.textOperators).toBe(before.textOperators);
  });

  it("text is still extractable after a no-op round-trip", async () => {
    const original = await buildInvoicePdf();
    const doc = await PDFDocument.load(original, {
      ignoreEncryption: false,
      throwOnInvalidObject: false,
    });
    const roundtripped = await doc.save({ useObjectStreams: false });

    const before = await extractText(original);
    const after = await extractText(roundtripped);
    expect(before).toContain("CONFIDENTIAL INVOICE");
    expect(after).toContain("CONFIDENTIAL INVOICE");
    expect(after).toContain("42.00");
  });
});
