/**
 * Build the app-wide Content Security Policy.
 *
 * 'unsafe-eval' is required in BOTH modes: PaddleOCR's WASM/JS loader
 * evaluates its model bootstrap code at runtime, so production OCR fails
 * with a CSP violation without it (Scan & Digitize error in the demo).
 * See node_modules/next/dist/docs/app/guides/content-security-policy.md.
 */
export function buildContentSecurityPolicy(isDevelopment: boolean): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}
