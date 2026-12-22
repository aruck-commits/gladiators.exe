/**
 * Client-side PDF export for Privacy Scan (P0, Problem Statement 5).
 *
 * Generates a simple, clean TEXT-ONLY PDF of the redacted text with pdf-lib
 * (already a project dependency, MIT). This is not a raster of any original
 * file and makes no claim to preserve original page layout or imagery.
 *
 * The wrapping/pagination/sanitising helpers are pure and exported so they can
 * be unit-tested without a browser or a real PDF render. This module lives
 * under `features/` on purpose: the privacy engine under `src/lib/privacy-engine`
 * must stay pure and dependency-light.
 */

/** Maximum wrapped characters per line (Helvetica-safe worst-case width). */
export const PDF_LINE_CHARS = 72;
/** Body lines per A4 page (~54 lines of ~13 pt leading). */
export const PDF_PAGE_LINES = 54;
/** Fixed, non-sensitive document title embedded in the PDF. */
export const REDACTED_PDF_TITLE = "Redacted document";

/**
 * Hard-wrap text for Helvetica body lines. Existing newlines are preserved
 * (blank lines included), tabs become spaces, and long lines break at the
 * last space inside the window or are split when a single "word" is longer
 * than a line. `[REDACTED]`-style tokens contain no spaces and stay verbatim.
 */
export function wrapLinesForPdf(text: string, maxChars: number): string[] {
  if (maxChars < 1) throw new RangeError("maxChars must be at least 1");
  const logicalLines = text.replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  for (const logical of logicalLines) {
    const line = logical.replace(/\t/g, "  ");
    if (line.length <= maxChars) {
      output.push(line);
      continue;
    }
    let rest = line;
    while (rest.length > maxChars) {
      const window = rest.slice(0, maxChars + 1);
      const breakAt = window.lastIndexOf(" ");
      if (breakAt <= 0) {
        // No usable space: hard-split at the window edge.
        output.push(rest.slice(0, maxChars));
        rest = rest.slice(maxChars);
      } else {
        output.push(rest.slice(0, breakAt));
        rest = rest.slice(breakAt + 1);
      }
    }
    output.push(rest);
  }
  return output;
}

/** Split already-wrapped lines into page-sized chunks; a page may be empty. */
export function paginatePdfLines(lines: string[], linesPerPage: number): string[][] {
  if (linesPerPage < 1) throw new RangeError("linesPerPage must be at least 1");
  if (lines.length === 0) return [[]];
  const pages: string[][] = [];
  for (let start = 0; start < lines.length; start += linesPerPage) {
    pages.push(lines.slice(start, start + linesPerPage));
  }
  return pages;
}

/**
 * Standard PDF Helvetica is limited to Windows-1252. Characters outside that
 * set (Devanagari, CJK, emoji, unpaired surrogates…) are replaced with `?` so
 * generation never fails; the UI documents this limitation to the user.
 */
const WINANSI_SPECIALS = new Set(
  [
    "\u20AC", "\u201A", "\u0192", "\u201E", "\u2026", "\u2020", "\u2021",
    "\u02C6", "\u2030", "\u0160", "\u2039", "\u0152", "\u017D", "\u2018",
    "\u2019", "\u201C", "\u201D", "\u2022", "\u2013", "\u2014", "\u02DC",
    "\u2122", "\u0161", "\u203A", "\u0153", "\u017E", "\u0178",
  ]
);

export function sanitizeTextForPdf(text: string): string {
  return text.replace(/[\s\S]/g, (char) => {
    if (char === "\n") return char;
    const code = char.charCodeAt(0);
    if (code >= 0x20 && code <= 0x7e) return char;
    if (code >= 0xa0 && code <= 0xff) return char;
    if (WINANSI_SPECIALS.has(char)) return char;
    return "?";
  });
}

/**
 * Build the PDF bytes for the redacted text. Pure input → bytes apart from
 * the lazy `pdf-lib` import; no network, no storage, nothing leaves the page.
 */
export async function buildRedactedPdfBytes(redactedText: string): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const document = await PDFDocument.create();
  document.setTitle(REDACTED_PDF_TITLE);
  document.setProducer("DPRIV Privacy Scan (local)");
  const font = await document.embedFont(StandardFonts.Helvetica);

  const lines = wrapLinesForPdf(sanitizeTextForPdf(redactedText), PDF_LINE_CHARS);
  const pages = paginatePdfLines(lines, PDF_PAGE_LINES);

  const width = 595.28; // A4
  const height = 841.89;
  const margin = 50;
  const fontSize = 10.5;
  const lineHeight = 13;
  const titleSize = 14;
  const titleOffset = 30;

  pages.forEach((pageLines, pageIndex) => {
    const page = document.addPage([width, height]);
    if (pageIndex === 0) {
      page.drawText(REDACTED_PDF_TITLE, {
        x: margin,
        y: height - margin,
        size: titleSize,
        font,
        color: rgb(0.12, 0.13, 0.15),
      });
    }
    const startY = height - margin - (pageIndex === 0 ? titleOffset : 0);
    pageLines.forEach((line, index) => {
      if (!line) return;
      page.drawText(line, {
        x: margin,
        y: startY - index * lineHeight,
        size: fontSize,
        font,
        color: rgb(0.1, 0.11, 0.13),
      });
    });
  });

  return document.save();
}
