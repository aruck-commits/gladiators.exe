/** Pure filename helpers for the redacted PDF output. */

export const MAX_BASE_NAME_LENGTH = 80;
export const FALLBACK_BASE_NAME = "redacted-document";

/**
 * Reduce an uploaded filename to a safe base name: no extension, no path
 * components, no control characters or Windows-reserved characters, bounded
 * length, non-empty.
 */
export function sanitizeBaseName(fileName: string): string {
  if (typeof fileName !== "string") return FALLBACK_BASE_NAME;
  let base = fileName.replace(/\.[^.]+$/, "");
  // Keep only the last path component, whatever separator was used.
  base = base.split(/[\\/]+/).pop() ?? base;
  // Control characters and characters Windows filenames reject.
  base = base.replace(/[\u0000-\u001f<>:"|?*]/g, " ");
  base = base.replace(/\s+/g, " ").trim();
  base = base.replace(/[. ]+$/, "");
  if (!base) return FALLBACK_BASE_NAME;
  if (base.length > MAX_BASE_NAME_LENGTH) {
    base = base.slice(0, MAX_BASE_NAME_LENGTH).replace(/[. ]+$/, "").trim();
  }
  return base || FALLBACK_BASE_NAME;
}

/** Output name for a redacted PDF, e.g. "scan-report.pdf" → "scan-report-redacted.pdf". */
export function redactedFileName(fileName: string): string {
  return `${sanitizeBaseName(fileName)}-redacted.pdf`;
}
