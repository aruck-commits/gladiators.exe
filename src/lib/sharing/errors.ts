/**
 * Shared error type for the P1-E server layer. Kept in its own module so the
 * low-level Supabase adapters and the route helpers can throw/catch it without
 * creating an import cycle.
 */
export class SharingServerError extends Error {
  readonly status: number;
  readonly code: string;
  /** Optional Retry-After hint (seconds), currently used for rate limiting. */
  readonly retryAfterSeconds?: number;

  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "SharingServerError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
