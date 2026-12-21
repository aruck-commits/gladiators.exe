import type { RedactPdfErrorCode } from "@/lib/pdf-redaction";

const KNOWN_CODES: readonly RedactPdfErrorCode[] = [
  "NOT_IN_BROWSER",
  "INVALID_FILE",
  "FILE_TOO_LARGE",
  "PAGE_LIMIT",
  "PDF_INVALID",
  "PDF_PASSWORD",
  "CANCELLED",
  "NO_REGIONS_SELECTED",
  "INVALID_REGION",
  "PAGE_OUT_OF_RANGE",
  "RENDER_FAILED",
  "ASSEMBLY_FAILED",
];

/** Extract a documented engine error code without trusting arbitrary shapes. */
export function getRedactErrorCode(error: unknown): RedactPdfErrorCode | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === "string" && (KNOWN_CODES as readonly string[]).includes(code)) {
      return code as RedactPdfErrorCode;
    }
  }
  return null;
}

/**
 * Map engine errors to short, safe, user-facing messages.
 * Never surfaces error details that could contain document content.
 */
export function describeRedactError(
  error: unknown,
  action: "open" | "export"
): string {
  switch (getRedactErrorCode(error)) {
    case "NOT_IN_BROWSER":
      return "PDF redaction runs entirely in the browser and needs an open page.";
    case "INVALID_FILE":
      return "Choose a non-empty PDF file (.pdf).";
    case "FILE_TOO_LARGE":
      return "This PDF is larger than the 25 MB local-processing limit.";
    case "PAGE_LIMIT":
      return "PDFs are limited to 30 pages for local redaction.";
    case "PDF_INVALID":
      return "This PDF could not be opened. It may be corrupted or use unsupported features.";
    case "PDF_PASSWORD":
      return "This PDF is password-protected. Remove the password before redacting it here.";
    case "CANCELLED":
      return "Redaction was cancelled. Your original file is unchanged.";
    case "NO_REGIONS_SELECTED":
      return "Select at least one region to redact.";
    case "INVALID_REGION":
    case "PAGE_OUT_OF_RANGE":
      return "A redaction box is outside the page bounds. Review the region list and try again.";
    case "RENDER_FAILED":
      return "A page could not be rasterized. The PDF may use image features this browser cannot handle.";
    case "ASSEMBLY_FAILED":
      return "The redacted PDF could not be assembled. Your original file is unchanged.";
    default:
      return action === "open"
        ? "Something went wrong while opening the PDF. Please try again."
        : "Something went wrong while exporting. Your original file is unchanged.";
  }
}
