import { describe, expect, it } from "vitest";
import { interpretPrivacyInstruction, redactText, scanText } from "@/lib/privacy-engine";

describe("advanced privacy detection", () => {
  it("detects names and contextual addresses without replacing P0 behavior", () => {
    const text = "Name: John Doe\nHome address: 12 Lake Road, Pune 411001\nEmail john@example.com";
    const result = scanText(text, { includeAdvanced: true });
    expect(result.findings.some((finding) => finding.category === "NAME" && finding.value === "John Doe")).toBe(true);
    expect(result.findings.some((finding) => finding.category === "ADDRESS" && finding.value.includes("12 Lake Road"))).toBe(true);
    expect(result.findings.some((finding) => finding.category === "EMAIL")).toBe(true);
    for (const finding of result.findings) expect(text.slice(finding.start, finding.end)).toBe(finding.value);
  });

  it("detects Indian identifiers and avoids an uncontextualized Aadhaar candidate", () => {
    const text = "PAN ABCDE1234F. Aadhaar: 1234 5678 9012. Passport: K1234567. Random 1234 5678 9012.";
    const result = scanText(text, { includeAdvanced: true });
    expect(result.findings.map((finding) => finding.category)).toEqual(expect.arrayContaining(["PAN", "AADHAAR", "PASSPORT"]));
    expect(result.findings.filter((finding) => finding.category === "AADHAAR")).toHaveLength(1);
  });

  it("detects financial identifiers and common secrets", () => {
    const text = "Bank account: 123456789012, IFSC HDFC0001234, UPI alex@oksbi, password: S3cret!, token eyJabc.def.ghi, key sk_live_1234567890123456";
    const result = scanText(text, { includeAdvanced: true });
    const categories = result.findings.map((finding) => finding.category);
    expect(categories).toEqual(expect.arrayContaining(["BANK_ACCOUNT", "IFSC", "UPI", "PASSWORD", "JWT", "API_KEY"]));
    expect(result.findings.every((finding) => finding.confidence !== undefined && finding.reviewStatus === "unreviewed")).toBe(true);
  });

  it("matches custom phrases case-insensitively and preserves exact offsets", () => {
    const text = "Project Falcon is restricted. project falcon should also be hidden.";
    const result = scanText(text, { includeAdvanced: true, customRules: [{ value: "Project Falcon", category: "CUSTOM_PHRASE" }] });
    const custom = result.findings.filter((finding) => finding.category === "CUSTOM_PHRASE");
    expect(custom).toHaveLength(2);
    expect(custom.map((finding) => text.slice(finding.start, finding.end))).toEqual(["Project Falcon", "project falcon"]);
  });

  it("interprets supported local rules and rejects unknown instructions", () => {
    const policy = interpretPrivacyInstruction("Remove all personal names, phone numbers and emails, but keep company names and dates.");
    expect(policy.selectCategories).toEqual(expect.arrayContaining(["NAME", "PHONE", "EMAIL"]));
    expect(() => interpretPrivacyInstruction("summarize this privately")).toThrow();
  });
});

describe("advanced redaction", () => {
  it("supports category labels and reports output verification", () => {
    const text = "Email ada@example.com and PAN ABCDE1234F";
    const scan = scanText(text, { includeAdvanced: true });
    const selected = scan.findings.map((finding) => finding.id);
    const result = redactText({
      sourceText: text,
      findings: scan.findings,
      selectedFindingIds: selected,
      replacementLabels: { EMAIL: "[EMAIL]", PAN: "[GOV_ID]" },
    });
    expect(result.redactedText).toContain("[EMAIL]");
    expect(result.redactedText).toContain("[GOV_ID]");
    expect(result.verification.verified).toBe(true);
  });
});
