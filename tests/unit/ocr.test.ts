import { describe, expect, it } from "vitest";
import { validateScanFile } from "@/lib/ocr/file-validation";
import { OcrError } from "@/lib/ocr/ocr-errors";
import { composeDigitizedMarkdown, composePrivacyText, processImage } from "@/lib/ocr/ocr-service";
import { createPageResult, reconstructText } from "@/lib/ocr/text-reconstruction";

function file(name: string, bytes: number[], type: string): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

describe("OCR file handling", () => {
  it("accepts a valid PNG signature and rejects a mismatched extension", async () => {
    await expect(validateScanFile(file("receipt.png", [0x89, 0x50, 0x4e, 0x47], "image/png"))).resolves.toMatchObject({ kind: "image" });
    await expect(validateScanFile(file("receipt.png", [0xff, 0xd8, 0xff], "image/png"))).rejects.toMatchObject({ code: "INVALID_FILE" });
  });

  it("rejects empty, unsupported and oversized files", async () => {
    await expect(validateScanFile(new File([], "empty.png", { type: "image/png" }))).rejects.toMatchObject({ code: "INVALID_FILE" });
    await expect(validateScanFile(file("notes.docx", [1, 2], "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))).rejects.toMatchObject({ code: "UNSUPPORTED_FILE_TYPE" });
    await expect(validateScanFile(file("large.png", [0x89, 0x50, 0x4e, 0x47], "image/png"), { maxImageBytes: 3, maxPdfBytes: 100, maxPdfPages: 30 })).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });
  });

  it("validates PDF signatures", async () => {
    await expect(validateScanFile(file("scan.pdf", Array.from(new TextEncoder().encode("%PDF-1.7")), "application/pdf"))).resolves.toMatchObject({ kind: "pdf" });
    await expect(validateScanFile(file("scan.pdf", [1, 2, 3], "application/pdf"))).rejects.toMatchObject({ code: "INVALID_FILE" });
  });
});

describe("OCR reconstruction and service boundary", () => {
  it("sorts OCR items into lines and flags low confidence", () => {
    const text = reconstructText([
      { text: "world", confidence: 0.5, polygon: [{ x: 60, y: 20 }, { x: 90, y: 20 }, { x: 90, y: 30 }, { x: 60, y: 30 }] },
      { text: "Hello", confidence: 0.9, polygon: [{ x: 10, y: 20 }, { x: 50, y: 20 }, { x: 50, y: 30 }, { x: 10, y: 30 }] },
      { text: "Next", confidence: 0.9, polygon: [{ x: 10, y: 60 }, { x: 40, y: 60 }, { x: 40, y: 70 }, { x: 10, y: 70 }] },
    ]);
    expect(text).toBe("Hello world\n\nNext");
    expect(createPageResult({ pageNumber: 1, width: 100, height: 100, source: "ocr", lines: [{ text: "uncertain", confidence: 0.4, polygon: [{ x: 0, y: 0 }] }] }).lowConfidence).toBe(true);
  });

  it("processes an image through a mocked adapter without loading OCR models", async () => {
    const adapter = { recognize: async () => createPageResult({ pageNumber: 1, width: 10, height: 10, source: "ocr", lines: [{ text: "Corrected invoice", confidence: 0.96, polygon: [{ x: 0, y: 0 }] }] }), dispose: async () => undefined };
    const result = await processImage(file("invoice.png", [0x89, 0x50, 0x4e, 0x47], "image/png"), adapter, { language: "en" });
    expect(result.pages[0].text).toBe("Corrected invoice");
    expect(composeDigitizedMarkdown("invoice.png", result.pages)).toContain("## Page 1");
    expect(composePrivacyText(result.pages)).toContain("Corrected invoice");
  });

  it("exposes typed OCR errors", () => {
    const error = new OcrError("CANCELLED", "cancelled", 2);
    expect(error.code).toBe("CANCELLED");
    expect(error.pageNumber).toBe(2);
  });
});
