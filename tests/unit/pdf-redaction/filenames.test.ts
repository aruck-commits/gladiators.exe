import { describe, expect, it } from "vitest";
import { redactedFileName, sanitizeBaseName } from "@/lib/pdf-redaction/filenames";

describe("sanitizeBaseName", () => {
  it("strips the extension", () => {
    expect(sanitizeBaseName("invoice.pdf")).toBe("invoice");
  });

  it("strips path components for both separators", () => {
    expect(sanitizeBaseName("C:\\Users\\someone\\report.pdf")).toBe("report");
    expect(sanitizeBaseName("../../etc/passwd.pdf")).toBe("passwd");
  });

  it("removes control and reserved characters", () => {
    expect(sanitizeBaseName("re\u0007port: final?.pdf")).toBe("re port final");
  });

  it("trims trailing dots and spaces (Windows rules)", () => {
    expect(sanitizeBaseName("document... .pdf")).toBe("document");
  });

  it("collapses whitespace", () => {
    expect(sanitizeBaseName("  scan   report  .pdf")).toBe("scan report");
  });

  it("caps length", () => {
    const long = `${"a".repeat(200)}.pdf`;
    expect(sanitizeBaseName(long).length).toBeLessThanOrEqual(80);
  });

  it("falls back to a stable name for unusable input", () => {
    expect(sanitizeBaseName(".pdf")).toBe("redacted-document");
    expect(sanitizeBaseName("")).toBe("redacted-document");
    expect(sanitizeBaseName("///")).toBe("redacted-document");
    expect(sanitizeBaseName(undefined as unknown as string)).toBe("redacted-document");
  });
});

describe("redactedFileName", () => {
  it("appends the -redacted suffix with the pdf extension", () => {
    expect(redactedFileName("scan-report.pdf")).toBe("scan-report-redacted.pdf");
  });

  it("sanitizes hostile names", () => {
    expect(redactedFileName("a:b|c?.pdf")).toBe("a b c-redacted.pdf");
  });
});
