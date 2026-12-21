import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest, inviteRecipient, SharingServerError } from "@/lib/sharing/server";
import { loadShare, requireOwner, logShareEvent } from "@/lib/sharing/share-server";
import { getAdminClient } from "@/lib/sharing/supabase";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export async function PATCH(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    const share = await loadShare(id);
    const user = await requireOwner(share);
    const body = await request.json() as { expiresAt?: string | null; watermark?: boolean; recipients?: Array<{ email: string; permission: string }> };

    if (body.expiresAt !== undefined && body.expiresAt !== null && (typeof body.expiresAt !== "string" || Number.isNaN(Date.parse(body.expiresAt)) || Date.parse(body.expiresAt) <= Date.now())) {
      throw new SharingServerError(400, "INVALID_EXPIRY", "The share expiry must be in the future.");
    }
    if (body.watermark !== undefined && typeof body.watermark !== "boolean") throw new SharingServerError(400, "INVALID_INPUT", "The watermark setting is invalid.");
    if (body.recipients !== undefined && (!Array.isArray(body.recipients) || body.recipients.length > 50)) throw new SharingServerError(400, "INVALID_RECIPIENTS", "Recipient settings are invalid.");

    const admin = getAdminClient();
    const addedRecipients: string[] = [];
    if (body.recipients) {
      for (const recipient of body.recipients) {
        const email = typeof recipient?.email === "string" ? recipient.email.trim().toLowerCase() : "";
        if (!EMAIL_PATTERN.test(email) || email.length > 320 || !["VIEWER", "COMMENTER", "EDITOR", "DOWNLOADER"].includes(recipient.permission)) {
          throw new SharingServerError(400, "INVALID_RECIPIENTS", "Recipient settings are invalid.");
        }
        const { error } = await admin.from("share_recipients").upsert(
          { share_id: id, recipient_email: email, permission: recipient.permission, invitation_status: "pending" },
          { onConflict: "share_id,recipient_email" },
        );
        if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The recipient settings could not be saved.");
        addedRecipients.push(email);
      }
    }

    // An expired share can be re-enabled by an explicit owner extension. A revoked
    // share is terminal and is never silently reactivated.
    const nextExpiresAt = body.expiresAt === undefined ? share.expires_at : body.expiresAt;
    const canReactivate = share.status === "expired" && (!nextExpiresAt || Date.parse(nextExpiresAt) > Date.now());
    const { error: updateError } = await admin.from("shares").update({
      expires_at: nextExpiresAt,
      watermark: body.watermark === undefined ? share.watermark : body.watermark,
      ...(canReactivate ? { status: "active" } : {}),
    }).eq("id", id);
    if (updateError) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The share settings could not be saved.");

    for (const email of addedRecipients) {
      const invited = await inviteRecipient(email);
      if (invited) {
        await admin.from("share_recipients").update({ invitation_status: "invited" }).eq("share_id", id).eq("recipient_email", email);
        await logShareEvent(id, "invitation_sent", user.id, "Owner");
      }
    }
    await logShareEvent(id, "permissions_changed", user.id, "Owner");
    return Response.json({ ok: true }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
