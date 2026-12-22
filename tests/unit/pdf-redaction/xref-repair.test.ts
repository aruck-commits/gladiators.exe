// @vitest-environment node
/**
 * Xref repair regression tests.
 *
 * Real-world PDFs with damaged/incremental cross-reference tables load in
 * pdf-lib with `throwOnInvalidObject: false` while SILENTLY DROPPING objects
 * (fonts, content streams) — the root cause of blank redacted exports.
 * These tests pin the repair pre-pass:
 *   1. a well-formed file passes through untouched (fast path),
 *   2. a file with a corrupted xref is rebuilt and still loads everywhere,
 *   3. the rebuilt file preserves fonts, content stream and extractable text.
 */

import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { repairPdfBytes } from "@/lib/pdf-redaction/xref-repair";

const TEXT_MARKER = "CONFIDENTIAL INVOICE TOTAL AMOUNT 42.00";

async function buildTextPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  page.drawText(TEXT_MARKER, { x: 56, y: 700, size: 14, font });
  page.drawText("Second line of body text", { x: 56, y: 660, size: 12, font });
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
  fontCount: number;
  contentLength: number;
}

async function inspectWithPdfLib(bytes: Uint8Array): Promise<Inspection> {
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: false,
    throwOnInvalidObject: false,
  });
  const page = doc.getPage(0);
  const context = doc.context;
  let fontCount = 0;
  const resValue = page.node.get(PDFName.of("Resources"));
  if (resValue) {
    const resources = context.lookup(resValue) as {
      get?(k: unknown): unknown;
    } | null;
    const fontDictValue = resources?.get?.(PDFName.of("Font"));
    if (fontDictValue) {
      const fontDict = context.lookup(fontDictValue as Parameters<typeof context.lookup>[0]) as {
        entries?(): Iterable<[unknown, unknown]>;
      } | null;
      if (fontDict?.entries) {
        for (const _ of fontDict.entries()) fontCount += 1;
      }
    }
  }
  const contentsValue = page.node.get(PDFName.of("Contents"));
  let contentLength = 0;
  if (contentsValue) {
    const resolved = context.lookup(contentsValue) as
      | { contents?: Uint8Array; size?(): number; get?(i: number): unknown }
      | null;
    const parts: unknown[] =
      resolved && typeof resolved.size === "function"
        ? Array.from({ length: resolved.size() }, (_, i) =>
            context.lookup(resolved.get!(i) as Parameters<typeof context.lookup>[0])
          )
        : [resolved];
    for (const part of parts) {
      const raw = (part as { contents?: Uint8Array } | undefined)?.contents;
      if (raw instanceof Uint8Array) contentLength += raw.byteLength;
    }
  }
  return { fontCount, contentLength };
}

describe("repairPdfBytes", () => {
  it("returns a well-formed file byte-identically (fast path)", async () => {
    const original = await buildTextPdf();
    const repaired = repairPdfBytes(original);
    expect(Buffer.from(repaired).equals(Buffer.from(original))).toBe(true);
  });

  it("recovers a file whose xref offsets and startxref are corrupted", async () => {
    const original = await buildTextPdf();
    const corrupted = Buffer.from(original);
    const latin = corrupted.toString("latin1");

    // 1. Garble the first in-use xref entry's offset (points at garbage now).
    const xrefAt = latin.indexOf("xref\n0 ");
    expect(xrefAt).toBeGreaterThan(0);
    const firstEntry = latin.indexOf("n", xrefAt + 10);
    expect(firstEntry).toBeGreaterThan(0);
    corrupted.write("9999999999", firstEntry - 10, "latin1");

    // 2. Garble the startxref pointer as well (classic truncated-tail damage).
    const startxrefAt = latin.lastIndexOf("startxref");
    expect(startxrefAt).toBeGreaterThan(0);
    const digitsStart = startxrefAt + "startxref".length;
    corrupted.write("4242424242", digitsStart, "latin1");

    const repaired = repairPdfBytes(new Uint8Array(corrupted));
    // The rebuild must actually have produced different bytes.
    expect(Buffer.from(repaired).equals(Buffer.from(original))).toBe(false);

    // The repaired file loads with its structure intact: font + content.
    const info = await inspectWithPdfLib(repaired);
    expect(info.fontCount).toBeGreaterThan(0);
    expect(info.contentLength).toBeGreaterThan(0);

    // And the text is still extractable.
    const text = await extractText(repaired);
    expect(text).toContain("CONFIDENTIAL INVOICE");
    expect(text).toContain("42.00");
  });

  it("leaves input untouched when it cannot find a catalog (never throws)", () => {
    // Not a PDF at all — under the minimum size it is returned as-is.
    const junk = new Uint8Array(8);
    expect(repairPdfBytes(junk)).toBe(junk);

    // A PDF-shaped buffer with no recoverable objects stays unchanged.
    const empty = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<< >>\nendobj\n");
    const repaired = repairPdfBytes(empty);
    expect(Buffer.from(repaired).equals(Buffer.from(empty))).toBe(true);
  });
});
