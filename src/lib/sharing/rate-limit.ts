import { createHash } from "node:crypto";
import { SharingServerError } from "./errors";

/**
 * Small in-memory fixed-window rate limiter for authentication and sensitive
 * share operations. Keys and identities are SHA-256 hashes; raw IP addresses
 * and email addresses are never retained in the limiter state.
 *
 * Limitation: this is per server instance. It raises the cost of casual
 * abuse and credential stuffing but is not a distributed rate limit. For
 * multi-instance deployments, also enable the hosting platform's edge rate
 * limiting (see docs/P1_E_SECURE_SHARING_REPORT.md).
 */

interface RateWindow {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateWindow>();
const MAX_TRACKED_KEYS = 10_000;

export function hashRateLimitIdentity(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

/** Best-effort client identity from standard proxy headers, hashed immediately. */
export function clientRateIdentity(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const candidate = forwarded || realIp || "unknown";
  return hashRateLimitIdentity(candidate);
}

function pruneExpired(now: number): void {
  for (const [key, window] of buckets) {
    if (window.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Consume one unit for `scope:identity`. Throws a 429 SharingServerError with a
 * Retry-After hint once `limit` units were used inside `windowMs`.
 * Exported for direct unit testing with an injectable clock.
 */
export function enforceRateLimit(scope: string, identity: string, limit: number, windowMs: number, now = Date.now()): void {
  const key = `${scope}:${identity}`;
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    if (buckets.size >= MAX_TRACKED_KEYS) pruneExpired(now);
    if (buckets.size >= MAX_TRACKED_KEYS) buckets.clear();
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  if (current.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    throw new SharingServerError(429, "RATE_LIMITED", `Too many attempts. Try again in ${retryAfterSeconds} seconds.`, retryAfterSeconds);
  }

  current.count += 1;
}

/** Test-only reset hook. Not called from application code. */
export function resetRateLimits(): void {
  buckets.clear();
}
