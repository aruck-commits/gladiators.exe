import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PDFDocument } from "pdf-lib";
import { PrivacyScanWorkspace } from "@/features/privacy-scan/PrivacyScanWorkspace";
import {
  buildRedactedPdfBytes,
  paginatePdfLines,
  sanitizeTextForPdf,
  wrapLinesForPdf,
  PDF_LINE_CHARS,
  PDF_PAGE_LINES,
} from "@/features/privacy-scan/pdf-export";
import {
  getHighlightedSegments,
  redactText,
  scanText,
} from "@/lib/privacy-engine";

/**
 * Integration tests: these import the REAL privacy engine from
 * @/lib/privacy-engine (no mocks). They verify the UI renders engine offsets
 * exactly and that redaction output flows through the engine unmodified.
 */
const EMAIL_ONE = "ada.lovelace@example.com";
const EMAIL_TWO = "grace.hopper@example.com";
const PHONE = "+91 98765 43210";
const SAMPLE = `Invoice contact: ${EMAIL_ONE} or call ${PHONE} today. Backup: ${EMAIL_TWO}.`;

describe("privacy engine contract (direct)", () => {
  it("scanText returns deterministic findings with exact offsets", () => {
    const result = scanText(SAMPLE);
    expect(result.sourceText).toBe(SAMPLE);
    expect(result.counts.EMAIL).toBe(2);
    expect(result.counts.PHONE).toBe(1);
    expect(result.findings).toHaveLength(3);
    for (const finding of result.findings) {
      expect(SAMPLE.slice(finding.start, finding.end)).toBe(finding.value);
    }
    // Sorted ascending by start.
    const starts = result.findings.map((finding) => finding.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it("redactText replaces only selected findings with [REDACTED]", () => {
    const scan = scanText(SAMPLE);
    const selected = scan.findings.slice(0, 1);
    const result = redactText({
      sourceText: scan.sourceText,
      findings: scan.findings,
      selectedFindingIds: selected.map((finding) => finding.id),
    });
    expect(result.redactedText).toContain("[REDACTED]");
    expect(result.redactedText).not.toContain(selected[0].value);
    expect(result.redactedFindings).toHaveLength(1);
    expect(result.remainingFindings).toHaveLength(2);
    expect(result.replacement).toBe("[REDACTED]");
  });

  it("getHighlightedSegments reconstructs the source exactly", () => {
    const scan = scanText(SAMPLE);
    const segments = getHighlightedSegments(scan.sourceText, scan.findings);
    expect(segments.map((segment) => segment.text).join("")).toBe(SAMPLE);
    expect(segments.filter((segment) => segment.findingId)).toHaveLength(3);
  });
});

describe("Privacy Scan workspace with the real engine", () => {
  it("scans, highlights at exact offsets, redacts and shows output", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);

    const textarea = screen.getByLabelText("Document text to scan");
    fireEvent.change(textarea, { target: { value: SAMPLE } });
    await user.click(screen.getByRole("button", { name: "Scan text" }));

    expect(
      await screen.findByRole("heading", { name: "Scan results" })
    ).toBeInTheDocument();
    expect(screen.getByText("3 findings")).toBeInTheDocument();

    const findingsSection = screen.getByRole("region", { name: "Findings" });
    expect(within(findingsSection).getByText("EMAIL 2")).toBeInTheDocument();
    expect(within(findingsSection).getByText("PHONE 1")).toBeInTheDocument();
    expect(screen.getByTestId("selected-count")).toHaveTextContent(
      "3 of 3 selected"
    );

    // Exact offsets: the highlighted container must reconstruct the source.
    const container = screen.getByTestId("highlighted-text");
    expect(container.textContent).toBe(SAMPLE);
    const marks = Array.from(container.querySelectorAll("mark"));
    expect(marks.map((mark) => mark.textContent)).toEqual([
      EMAIL_ONE,
      PHONE,
      EMAIL_TWO,
    ]);

    // Deselect the last email, then redact the rest.
    const checkboxes = within(findingsSection).getAllByRole("checkbox");
    await user.click(checkboxes[2]);
    expect(screen.getByTestId("selected-count")).toHaveTextContent(
      "2 of 3 selected"
    );
    await user.click(screen.getByRole("button", { name: "Redact selected" }));

    expect(
      await screen.findByRole("heading", { name: "Redacted output" })
    ).toBeInTheDocument();
    const redacted = screen.getByTestId("redacted-text");
    expect(redacted.textContent).toContain("[REDACTED]");
    expect(redacted.textContent).not.toContain(EMAIL_ONE);
    expect(redacted.textContent).not.toContain(PHONE);
    expect(redacted.textContent).toContain(EMAIL_TWO);
    expect(screen.getByTestId("redaction-counts")).toHaveTextContent(
      "2 redacted"
    );
    expect(screen.getByTestId("redaction-counts")).toHaveTextContent(
      "1 still in text"
    );
  });

  it("reports the no-findings state for clean text", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);

    const textarea = screen.getByLabelText("Document text to scan");
    fireEvent.change(textarea, { target: { value: "The quarterly report is attached for review." } });
    await user.click(screen.getByRole("button", { name: "Scan text" }));

    expect(
      await screen.findByRole("heading", { name: "No findings detected" })
    ).toBeInTheDocument();
    expect(screen.getByText("No findings")).toBeInTheDocument();
  });
});

/**
 * PDF export helpers for the redacted output. jsdom cannot rasterise or
 * visually render PDFs, so the pure wrapping/pagination/sanitising logic is
 * tested directly, and the generated bytes are re-parsed with pdf-lib itself.
 */
describe("redacted PDF export helpers (pure parts)", () => {
  it("wraps long lines at the last space without ever splitting [REDACTED]", () => {
    const text = `${"[REDACTED] ".repeat(40).trim()} end of document.`;
    const lines = wrapLinesForPdf(text, PDF_LINE_CHARS);

    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(PDF_LINE_CHARS);
    }
    // Tokens contain no spaces, so each "[" must open a complete token.
    for (const line of lines) {
      if (line.includes("[")) expect(line.includes("[REDACTED]")).toBe(true);
    }
    expect((lines.join(" ").match(/\[REDACTED\]/g) ?? [])).toHaveLength(40);
  });

  it("hard-splits words longer than a line and preserves newlines and tabs", () => {
    const unbreakable = wrapLinesForPdf("x".repeat(200), PDF_LINE_CHARS);
    expect(unbreakable.map((line) => line.length)).toEqual([
      PDF_LINE_CHARS,
      PDF_LINE_CHARS,
      200 - 2 * PDF_LINE_CHARS,
    ]);
    expect(unbreakable.join("")).toBe("x".repeat(200));

    expect(wrapLinesForPdf("a\n\nb", PDF_LINE_CHARS)).toEqual(["a", "", "b"]);
    expect(wrapLinesForPdf("name:\tvalue", PDF_LINE_CHARS)).toEqual(["name:  value"]);
  });

  it("paginates wrapped lines into page-sized chunks", () => {
    const lines = Array.from({ length: 120 }, (_, index) => `line ${index}`);
    const pages = paginatePdfLines(lines, PDF_PAGE_LINES);
    expect(pages.map((page) => page.length)).toEqual([PDF_PAGE_LINES, PDF_PAGE_LINES, 12]);
    expect(pages.flat()).toEqual(lines);

    expect(paginatePdfLines([], PDF_PAGE_LINES)).toEqual([[]]);
  });

  it("keeps Windows-1252 text and replaces unencodable characters with ?", () => {
    expect(sanitizeTextForPdf("café “quoted” — dash")).toBe("café “quoted” — dash");
    expect(sanitizeTextForPdf("devanagari त emoji 🌟")).toBe("devanagari ? emoji ??");
    expect(sanitizeTextForPdf("line\nbreak")).toBe("line\nbreak");
  });

  it("generates a valid multi-page PDF whose metadata is content-free", async () => {
    const text = Array.from({ length: 60 }, (_, index) => `Line ${index}: [REDACTED] value`).join("\n");
    const bytes = await buildRedactedPdfBytes(text);

    expect(Buffer.from(bytes.slice(0, 6)).toString("latin1")).toBe("%PDF-1");
    const document = await PDFDocument.load(bytes);
    // 60 wrapped lines → 54 + 6 across two A4 pages.
    expect(document.getPageCount()).toBe(2);
    expect(document.getTitle()).toBe("Redacted document");
  });

  it("still produces a valid single-page PDF for empty redacted text", async () => {
    const bytes = await buildRedactedPdfBytes("");
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
    const document = await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(1);
  });
});
