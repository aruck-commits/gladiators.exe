import type { PrivacyEngineErrorCode } from "@/lib/privacy-engine";

const KNOWN_CODES: readonly string[] = [
  "EMPTY_INPUT",
  "INPUT_TOO_LARGE",
  "INVALID_FINDING",
  "INVALID_SELECTION",
  "INVALID_RULE",
  "OVERLAPPING_FINDINGS",
  "SOURCE_MISMATCH",
];

/** Extract a documented engine error code without trusting arbitrary shapes. */
export function getEngineErrorCode(error: unknown): PrivacyEngineErrorCode | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code: unknown }).code;
    if (typeof code === "string" && KNOWN_CODES.includes(code)) {
      return code as PrivacyEngineErrorCode;
    }
  }
  return null;
}

/**
 * Map engine errors to short, safe, user-facing messages.
 * Never surfaces error messages or stack traces — they could contain
 * document content and are useless to end users.
 */
export function describeEngineError(
  error: unknown,
  action: "scan" | "redact"
): string {
  switch (getEngineErrorCode(error)) {
    case "EMPTY_INPUT":
      return "Enter or paste some text before scanning.";
    case "INPUT_TOO_LARGE":
      return "This text is too large for a single scan. Shorten it and try again.";
    case "INVALID_FINDING":
    case "OVERLAPPING_FINDINGS":
    case "SOURCE_MISMATCH":
      return "The scan results no longer match the original text. Use “Scan again” to run a fresh scan.";
    case "INVALID_SELECTION":
      return "Your current selection is no longer valid. Review the findings and try again.";
    case "INVALID_RULE":
      return "A custom privacy rule is invalid. Use a non-empty phrase up to 120 characters.";
    default:
      return action === "scan"
        ? "Something went wrong while scanning. Your text was not changed — please try again."
        : "Something went wrong while redacting. Your text was not changed — please try again.";
  }
}
