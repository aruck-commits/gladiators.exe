/**
 * Build the app-wide Content Security Policy.
 *
 * Next.js dev mode needs 'unsafe-eval' so React can reconstruct server error
 * stacks in the browser. Production builds keep the stricter script policy.
 * See node_modules/next/dist/docs/app/guides/content-security-policy.md.
 */
export function buildContentSecurityPolicy(isDevelopment: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}
