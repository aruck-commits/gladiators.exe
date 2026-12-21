import { downloadEncryptedObject, getCurrentUser, requireCurrentUser, type SupabaseUser } from "./server";
import { SharingServerError } from "./errors";
import { getAdminClient } from "./supabase";
import { maskedEmail } from "./identity";
import type { SharePermission, ShareStatus } from "./types";

export interface ShareRow {
  id: string;
  owner_id: string;
  object_path: string;
  encrypted_metadata: unknown;
  access_mode: "secret-link" | "password";
  status: ShareStatus;
  expires_at: string | null;
  watermark: boolean;
  classification: string | null;
  revision: number;
  created_at: string;
  document_version: number;
}

export interface RecipientRow {
  id: string;
  share_id: string;
  recipient_email: string;
  permission: Exclude<SharePermission, "OWNER">;
  invitation_status: "pending" | "invited" | "accepted" | "revoked";
  created_at: string;
}

export interface ShareAccess {
  user: SupabaseUser | null;
  permission: SharePermission;
  recipientEmail: string | null;
}

function supabaseFailure(): never {
  throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The sharing service could not complete that operation.");
}

/** Human-readable, non-sensitive actor label stored with activity events. */
export function actorLabelFor(access: ShareAccess): string {
  if (access.permission === "OWNER") return "Owner";
  return access.recipientEmail ? maskedEmail(access.recipientEmail) : "Recipient";
}

export async function loadShare(shareId: string): Promise<ShareRow> {
  const { data, error } = await getAdminClient().from("shares").select("*").eq("id", shareId).maybeSingle();
  if (error) supabaseFailure();
  if (!data) throw new SharingServerError(404, "SHARE_NOT_FOUND", "That share does not exist.");
  return data as ShareRow;
}

export async function loadRecipients(shareId: string): Promise<RecipientRow[]> {
  const { data, error } = await getAdminClient().from("share_recipients").select("*").eq("share_id", shareId);
  if (error) supabaseFailure();
  return (data ?? []) as RecipientRow[];
}

export async function loadPasswordWrapper(shareId: string): Promise<unknown | null> {
  const { data, error } = await getAdminClient().from("share_key_wrappers").select("wrapper").eq("share_id", shareId).maybeSingle();
  if (error) supabaseFailure();
  return (data as { wrapper?: unknown } | null)?.wrapper ?? null;
}

/**
 * Server-side lifecycle gate applied to every share operation. Expired shares
 * are marked expired on the first rejected request; revoked/expired status can
 * never be bypassed by client timestamps or cached metadata.
 */
export async function ensureShareActive(share: ShareRow, now = Date.now()): Promise<void> {
  if (share.status === "revoked") throw new SharingServerError(410, "SHARE_REVOKED", "This share has been revoked.");
  if (share.status === "expired") throw new SharingServerError(410, "SHARE_EXPIRED", "This share has expired.");
  if (share.status !== "active") throw new SharingServerError(410, "SHARE_UNAVAILABLE", "This share is unavailable.");
  if (share.expires_at && Date.parse(share.expires_at) <= now) {
    // Best effort: the denial below is authoritative even if the status write fails.
    await getAdminClient().from("shares").update({ status: "expired" }).eq("id", share.id).then(() => undefined, () => undefined);
    throw new SharingServerError(410, "SHARE_EXPIRED", "This share has expired.");
  }
}

/**
 * Resolves the caller's effective permission for a share:
 * - inactive/expired/revoked shares are denied for everyone;
 * - the owner always gets OWNER (after email verification);
 * - shares with an email allowlist require a verified, invited identity;
 * - shares without an allowlist behave as bearer links (VIEWER for anyone with the link).
 */
export async function authorizeShare(share: ShareRow, requireRecipientVerification = true): Promise<ShareAccess> {
  await ensureShareActive(share);
  const user = await getCurrentUser();
  if (user && requireRecipientVerification && !user.email_confirmed_at) {
    throw new SharingServerError(403, "EMAIL_NOT_VERIFIED", "Verify your email before opening this share.");
  }
  if (user && user.id === share.owner_id) return { user, permission: "OWNER", recipientEmail: user.email };
  const recipients = await loadRecipients(share.id);
  if (recipients.length === 0) return { user, permission: "VIEWER", recipientEmail: user?.email ?? null };
  if (!user) throw new SharingServerError(401, "AUTH_REQUIRED", "Sign in with an invited, verified email address.");
  const recipient = recipients.find((item) => item.recipient_email.toLowerCase() === user.email.toLowerCase() && item.invitation_status !== "revoked");
  if (!recipient) throw new SharingServerError(403, "RECIPIENT_NOT_ALLOWED", "Your account is not authorized for this share.");
  if (recipient.invitation_status !== "accepted") {
    await getAdminClient().from("share_recipients").update({ invitation_status: "accepted" }).eq("id", recipient.id);
  }
  return { user, permission: recipient.permission, recipientEmail: recipient.recipient_email };
}

export async function requireOwner(share: ShareRow): Promise<SupabaseUser> {
  const user = await requireCurrentUser();
  if (user.id !== share.owner_id) throw new SharingServerError(403, "OWNER_REQUIRED", "Only the share owner can perform this action.");
  return user;
}

export async function requirePermission(share: ShareRow, permissions: SharePermission[]): Promise<ShareAccess & { user: SupabaseUser }> {
  const access = await authorizeShare(share);
  if (!access.user || !permissions.includes(access.permission)) {
    throw new SharingServerError(403, "PERMISSION_DENIED", "Your share permission does not allow this action.");
  }
  return { ...access, user: access.user };
}

export async function logShareEvent(shareId: string, eventType: string, actorId: string | null, actorLabel: string | null = null): Promise<void> {
  const { error } = await getAdminClient().from("share_events").insert({ share_id: shareId, actor_id: actorId, actor_label: actorLabel, event_type: eventType });
  if (error) supabaseFailure();
}

export async function objectForShare(share: ShareRow): Promise<unknown> {
  const raw = await downloadEncryptedObject(share.object_path);
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new SharingServerError(502, "INVALID_OBJECT", "The encrypted share object is invalid.");
  }
}

export async function recordVersion(shareId: string, objectPath: string, revision: number): Promise<void> {
  const { error } = await getAdminClient().from("share_versions").insert({ share_id: shareId, object_path: objectPath, revision });
  if (error) supabaseFailure();
}
