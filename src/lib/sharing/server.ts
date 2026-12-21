import type { NextRequest } from "next/server";
import { getSupabasePublicConfig, getSupabaseServerConfig } from "./config";
import { SharingServerError } from "./errors";
import { getAdminClient, getAuthClient } from "./supabase";

export { SharingServerError } from "./errors";

export interface SupabaseUser {
  id: string;
  email: string;
  email_confirmed_at: string | null;
}

export const SHARE_BUCKET = "dpriv-shares";
const MAX_SHARE_OBJECT_CHARS = 10 * 1024 * 1024;
const OBJECT_PATH_PATTERN = /^[A-Za-z0-9_-]{16,128}\/[0-9]{1,9}\.json$/u;

export function requireServerConfig() {
  const config = getSupabaseServerConfig();
  if (!config) throw new SharingServerError(503, "CONFIGURATION_REQUIRED", "Secure sharing is not configured for this deployment.");
  return config;
}

/**
 * Validates the signed-in user through Supabase Auth (server-side token
 * verification via the official SSR client — never trusts a decoded JWT alone).
 */
export async function getCurrentUser(): Promise<SupabaseUser | null> {
  if (!getSupabasePublicConfig()) return null;
  const supabase = await getAuthClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) return null;
  return {
    id: data.user.id,
    email: data.user.email.toLowerCase(),
    email_confirmed_at: data.user.email_confirmed_at ?? null,
  };
}

export async function requireCurrentUser(): Promise<SupabaseUser> {
  const user = await getCurrentUser();
  if (!user) throw new SharingServerError(401, "AUTH_REQUIRED", "Sign in to use secure sharing.");
  if (!user.email_confirmed_at) throw new SharingServerError(403, "EMAIL_NOT_VERIFIED", "Verify your email before using secure sharing.");
  return user;
}

/** Restricts storage references to `<shareId>/<revision>.json` inside the private bucket. */
export function assertShareObjectPath(objectPath: string): void {
  if (!OBJECT_PATH_PATTERN.test(objectPath)) {
    throw new SharingServerError(400, "INVALID_OBJECT_PATH", "The encrypted object reference is invalid.");
  }
}

/**
 * Stores an already-encrypted share object in the private bucket via the
 * service-role Storage API. Upsert is disabled so revisions cannot be silently
 * overwritten and stale-path uploads are rejected.
 */
export async function uploadEncryptedObject(objectPath: string, content: string): Promise<void> {
  assertShareObjectPath(objectPath);
  if (!content || content.length > MAX_SHARE_OBJECT_CHARS) {
    throw new SharingServerError(400, "INVALID_SHARE_OBJECT", "The encrypted share object is invalid.");
  }
  const { error } = await getAdminClient()
    .storage.from(SHARE_BUCKET)
    .upload(objectPath, new Blob([content], { type: "application/json" }), {
      contentType: "application/json",
      upsert: false,
      cacheControl: "0",
    });
  if (error) {
    const statusCode = String((error as { statusCode?: string }).statusCode ?? "");
    if (statusCode === "409") throw new SharingServerError(409, "SHARE_CONFLICT", "This shared document changed elsewhere. Reload before editing.");
    throw new SharingServerError(502, "STORAGE_UPLOAD_FAILED", "The encrypted share object could not be stored.");
  }
}

export async function downloadEncryptedObject(objectPath: string): Promise<string> {
  assertShareObjectPath(objectPath);
  const { data, error } = await getAdminClient().storage.from(SHARE_BUCKET).download(objectPath);
  if (error || !data) throw new SharingServerError(502, "STORAGE_READ_FAILED", "The encrypted share object could not be read.");
  const text = await data.text();
  if (text.length > MAX_SHARE_OBJECT_CHARS) throw new SharingServerError(502, "INVALID_OBJECT", "The encrypted share object is invalid.");
  return text;
}

/**
 * Sends a Supabase Auth invitation email (processed by Supabase, which therefore
 * sees the recipient address; it never sees document content or share keys).
 */
export async function inviteRecipient(email: string): Promise<boolean> {
  const redirectTo = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/u, "");
  const { error } = await getAdminClient().auth.admin.inviteUserByEmail(
    email,
    redirectTo ? { redirectTo: `${redirectTo}/login` } : undefined,
  );
  return !error;
}

export function jsonError(error: unknown): Response {
  if (error instanceof SharingServerError) {
    const headers: Record<string, string> = { ...noStoreHeaders() };
    if (error.retryAfterSeconds) headers["Retry-After"] = String(error.retryAfterSeconds);
    return Response.json({ error: error.message, code: error.code }, { status: error.status, headers });
  }
  if (error instanceof SyntaxError) {
    return Response.json({ error: "The request body is invalid.", code: "INVALID_INPUT" }, { status: 400, headers: noStoreHeaders() });
  }
  return Response.json({ error: "The sharing service could not complete that operation.", code: "SHARING_ERROR" }, { status: 500, headers: noStoreHeaders() });
}

export function noStoreHeaders(): Record<string, string> {
  return { "Cache-Control": "no-store, no-cache, must-revalidate", Pragma: "no-cache", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
}

export function shareIdFromRequest(request: NextRequest): string {
  // Routes are shaped /api/shares/<id> or /api/shares/<id>/<action>; the id is
  // the segment right after "shares" (never the trailing action name).
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  const sharesIndex = segments.indexOf("shares");
  const id = sharesIndex >= 0 ? segments[sharesIndex + 1] ?? "" : "";
  if (!/^[A-Za-z0-9_-]{16,128}$/u.test(id)) throw new SharingServerError(400, "INVALID_SHARE_ID", "The share identifier is invalid.");
  return id;
}
