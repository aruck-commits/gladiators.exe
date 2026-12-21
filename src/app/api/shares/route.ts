import { inviteRecipient, requireCurrentUser, jsonError, noStoreHeaders, SharingServerError, uploadEncryptedObject } from "@/lib/sharing/server";
import { loadRecipients, logShareEvent } from "@/lib/sharing/share-server";
import { getAdminClient, getAuthClient } from "@/lib/sharing/supabase";
import { enforceRateLimit, hashRateLimitIdentity } from "@/lib/sharing/rate-limit";
import type { ShareCreationInput, ShareSummary } from "@/lib/sharing/types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;
const MAX_ENVELOPE_CHARS = 16 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = ["text/plain", "text/markdown"];

function isEncryptedEnvelope(value: unknown): value is { algorithm: "AES-256-GCM"; iv: string; ciphertext: string; aad: string } {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return candidate.algorithm === "AES-256-GCM"
    && typeof candidate.iv === "string" && candidate.iv.length > 0 && candidate.iv.length <= 64
    && typeof candidate.ciphertext === "string" && candidate.ciphertext.length > 0 && candidate.ciphertext.length <= MAX_ENVELOPE_CHARS
    && typeof candidate.aad === "string" && candidate.aad.length > 0 && candidate.aad.length <= 512;
}

function assertInput(value: ShareCreationInput): void {
  if (!value || typeof value !== "object") throw new SharingServerError(400, "INVALID_INPUT", "The share request is invalid.");
  if (!/^[A-Za-z0-9_-]{16,128}$/u.test(value.shareId)) throw new SharingServerError(400, "INVALID_SHARE_ID", "The share identifier is invalid.");
  if (typeof value.documentId !== "string" || value.documentId.length === 0 || value.documentId.length > 256) throw new SharingServerError(400, "INVALID_INPUT", "The document reference is invalid.");
  if (!Number.isInteger(value.documentVersion) || value.documentVersion <= 0) throw new SharingServerError(400, "INVALID_INPUT", "The document version is invalid.");
  if (!isEncryptedEnvelope(value.encryptedObject) || !ALLOWED_CONTENT_TYPES.includes(String((value.encryptedObject as { contentType?: unknown }).contentType))) throw new SharingServerError(400, "INVALID_SHARE_OBJECT", "The encrypted share object is invalid.");
  if (!isEncryptedEnvelope(value.encryptedMetadata)) throw new SharingServerError(400, "INVALID_SHARE_METADATA", "The encrypted share metadata is invalid.");
  if (!Array.isArray(value.recipients) || value.recipients.length > 50 || value.recipients.some((item) => !item || typeof item.email !== "string" || !EMAIL_PATTERN.test(item.email.trim()) || item.email.length > 320 || !["VIEWER", "COMMENTER", "EDITOR", "DOWNLOADER"].includes(item.permission))) throw new SharingServerError(400, "INVALID_RECIPIENTS", "Recipient emails or permissions are invalid.");
  if (!["secret-link", "password"].includes(value.accessMode)) throw new SharingServerError(400, "INVALID_ACCESS_MODE", "The share access mode is invalid.");
  if (value.accessMode === "password" && !value.passwordWrapper) throw new SharingServerError(400, "MISSING_PASSWORD_WRAPPER", "A password-protected share requires an encrypted key wrapper.");
  if (value.passwordWrapper) {
    const wrapper = value.passwordWrapper;
    if (wrapper.algorithm !== "AES-256-GCM" || typeof wrapper.iv !== "string" || typeof wrapper.ciphertext !== "string" || typeof wrapper.aad !== "string"
      || wrapper.kdf?.algorithm !== "PBKDF2-HMAC-SHA-256" || !Number.isInteger(wrapper.kdf.iterations) || wrapper.kdf.iterations < 600_000 || typeof wrapper.kdf.salt !== "string" || wrapper.kdf.salt.length === 0) {
      throw new SharingServerError(400, "INVALID_PASSWORD_WRAPPER", "The password key wrapper is invalid.");
    }
  }
  if (value.expiresAt !== null && (typeof value.expiresAt !== "string" || Number.isNaN(Date.parse(value.expiresAt)) || Date.parse(value.expiresAt) <= Date.now())) throw new SharingServerError(400, "INVALID_EXPIRY", "The share expiry must be in the future.");
  if (value.classification !== undefined && (typeof value.classification !== "string" || value.classification.length > 120)) throw new SharingServerError(400, "INVALID_INPUT", "The classification label is invalid.");
}

function toSummary(row: Record<string, unknown>, recipients: Array<{ recipient_email: string; permission: ShareSummary["recipients"][number]["permission"]; invitation_status: ShareSummary["recipients"][number]["invitationStatus"] }>): ShareSummary {
  return { id: String(row.id), ownerId: String(row.owner_id), encryptedMetadata: row.encrypted_metadata as ShareSummary["encryptedMetadata"], status: row.status as ShareSummary["status"], accessMode: row.access_mode as ShareSummary["accessMode"], expiresAt: row.expires_at ? String(row.expires_at) : null, revision: Number(row.revision), createdAt: String(row.created_at), recipients: recipients.map((item) => ({ email: item.recipient_email, permission: item.permission, invitationStatus: item.invitation_status })) };
}

export async function POST(request: Request) {
  try {
    const user = await requireCurrentUser();
    enforceRateLimit("share:create", hashRateLimitIdentity(user.id), 30, 10 * 60_000);
    const input = await request.json() as ShareCreationInput;
    assertInput(input);
    // Duplicate emails in one request collapse to the last stated permission so
    // the recipients insert cannot violate its unique (share_id, email) key.
    const recipientMap = new Map<string, ShareCreationInput["recipients"][number]>();
    for (const recipient of input.recipients) recipientMap.set(recipient.email.trim().toLowerCase(), { email: recipient.email.trim().toLowerCase(), permission: recipient.permission });
    const recipients = [...recipientMap.values()];

    const objectPath = `${input.shareId}/1.json`;
    const auth = await getAuthClient();
    const admin = getAdminClient();

    // RLS-backed insert: PostgreSQL enforces owner_id = auth.uid().
    const { data: shareData, error: shareError } = await auth.from("shares").insert({
      id: input.shareId,
      owner_id: user.id,
      document_reference: input.documentId,
      document_version: input.documentVersion,
      object_path: objectPath,
      encrypted_metadata: input.encryptedMetadata,
      access_mode: input.accessMode,
      status: "uploading",
      expires_at: input.expiresAt,
      watermark: Boolean(input.watermark),
      classification: input.classification?.trim() || null,
      revision: 1,
    }).select("*").single();
    if (shareError?.code === "23505") throw new SharingServerError(409, "SHARE_CONFLICT", "A share with this identifier already exists. Try again.");
    if (shareError || !shareData) throw new SharingServerError(500, "SHARE_CREATE_FAILED", "The share could not be created.");

    try {
      if (recipients.length) {
        const { error } = await auth.from("share_recipients").insert(recipients.map((recipient) => ({
          share_id: input.shareId,
          recipient_email: recipient.email,
          permission: recipient.permission,
          invitation_status: "pending",
        })));
        if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The share recipients could not be saved.");
      }
      if (input.passwordWrapper) {
        const { error } = await auth.from("share_key_wrappers").insert({
          share_id: input.shareId,
          wrapping_method: "password",
          kdf_algorithm: input.passwordWrapper.kdf.algorithm,
          kdf_parameters: input.passwordWrapper.kdf,
          wrapper: input.passwordWrapper,
        });
        if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The password key wrapper could not be saved.");
      }
      await uploadEncryptedObject(objectPath, JSON.stringify(input.encryptedObject));
      const { data: activated, error: activateError } = await auth.from("shares").update({ status: "active" }).eq("id", input.shareId).select("*").single();
      if (activateError || !activated) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The share could not be activated.");
      await logShareEvent(input.shareId, "share_created", user.id, "Owner");
      for (const recipient of recipients) {
        const email = recipient.email;
        const invited = await inviteRecipient(email);
        if (invited) {
          await admin.from("share_recipients").update({ invitation_status: "invited" }).eq("share_id", input.shareId).eq("recipient_email", email);
        }
        await logShareEvent(input.shareId, "invitation_sent", user.id, "Owner");
      }

      return Response.json({ share: toSummary(activated as Record<string, unknown>, recipients.map((recipient) => ({ recipient_email: recipient.email, permission: recipient.permission, invitation_status: "pending" }))) }, { headers: noStoreHeaders() });
    } catch (error) {
      // Roll back to an unusable state; never leave a half-created share active.
      await admin.from("shares").update({ status: "revoked" }).eq("id", input.shareId).then(() => undefined, () => undefined);
      throw error;
    }
  } catch (error) { return jsonError(error); }
}

export async function GET() {
  try {
    const user = await requireCurrentUser();
    const auth = await getAuthClient();
    const { data, error } = await auth.from("shares").select("*").eq("owner_id", user.id).order("created_at", { ascending: false });
    if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The sharing service could not complete that operation.");
    const rows = (data ?? []) as Record<string, unknown>[];
    const shares = await Promise.all(rows.map(async (row) => toSummary(row, await loadRecipients(String(row.id)))));
    return Response.json({ shares }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
