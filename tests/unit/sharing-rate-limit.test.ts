import { beforeEach, describe, expect, it } from "vitest";
import { clientRateIdentity, enforceRateLimit, hashRateLimitIdentity, resetRateLimits } from "@/lib/sharing/rate-limit";
import { SharingServerError } from "@/lib/sharing/errors";

beforeEach(() => {
  resetRateLimits();
});

function forwardedRequest(ip: string): Request {
  return {
    headers: { get: (name: string) => (name.toLowerCase() === "x-forwarded-for" ? `${ip}, 10.0.0.1` : null) },
  } as unknown as Request;
}

describe("sharing rate limiter", () => {
  it("allows requests up to the limit, then rejects with 429 and a Retry-After hint", () => {
    const now = 1_000_000;
    for (let attempt = 0; attempt < 3; attempt += 1) enforceRateLimit("auth:login", "identity-a", 3, 60_000, now);

    let error: unknown;
    try {
      enforceRateLimit("auth:login", "identity-a", 3, 60_000, now + 1_000);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(SharingServerError);
    expect(error).toMatchObject({ status: 429, code: "RATE_LIMITED", retryAfterSeconds: 59 });
  });

  it("resets the window once it elapses", () => {
    const now = 2_000_000;
    enforceRateLimit("share:access", "identity-b", 1, 60_000, now);
    expect(() => enforceRateLimit("share:access", "identity-b", 1, 60_000, now + 59_999)).toThrow(SharingServerError);
    expect(() => enforceRateLimit("share:access", "identity-b", 1, 60_000, now + 60_000)).not.toThrow();
    expect(() => enforceRateLimit("share:access", "identity-b", 1, 60_000, now + 60_001)).toThrow(SharingServerError);
  });

  it("isolates limits by scope and identity", () => {
    const now = 3_000_000;
    enforceRateLimit("auth:login", "identity-c", 1, 60_000, now);
    expect(() => enforceRateLimit("auth:login", "identity-c", 1, 60_000, now + 1)).toThrow(SharingServerError);
    expect(() => enforceRateLimit("auth:signup", "identity-c", 1, 60_000, now + 1)).not.toThrow();
    expect(() => enforceRateLimit("auth:login", "identity-d", 1, 60_000, now + 1)).not.toThrow();
  });

  it("hashes client identities and never keeps raw IP addresses or emails in the key", () => {
    const request = forwardedRequest("203.0.113.7");
    const identity = clientRateIdentity(request);
    expect(identity).toHaveLength(24);
    expect(identity).not.toContain("203.0.113.7");
    expect(identity).toBe(clientRateIdentity(request));
    expect(hashRateLimitIdentity("recipient@example.test")).not.toContain("recipient");
    expect(clientRateIdentity({ headers: { get: () => null } } as unknown as Request)).toHaveLength(24);
  });
});
