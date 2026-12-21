import { requireCurrentUser, jsonError, noStoreHeaders, SharingServerError } from "@/lib/sharing/server";
import { loadRecipients } from "@/lib/sharing/share-server";
import { getAuthClient } from "@/lib/sharing/supabase";
import type { ShareSummary } from "@/lib/sharing/types";

export async function GET() {
  try {
    const user = await requireCurrentUser();
    const auth = await getAuthClient();
    const { data: recipientRows, error: recipientError } = await auth.from("share_recipients").select("share_id").eq("recipient_email", user.email).neq("invitation_status", "revoked");
    if (recipientError) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The sharing service could not complete that operation.");

    const shares: ShareSummary[] = [];
    for (const row of (recipientRows ?? []) as Array<{ share_id: string }>) {
      const { data: shareRows, error: shareError } = await auth.from("shares").select("*").eq("id", row.share_id).limit(1);
      if (shareError) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The sharing service could not complete that operation.");
      const share = ((shareRows ?? []) as Record<string, unknown>[])[0];
      if (!share) continue;
      // Recipients only ever see their own allowlist entry, never other recipients' emails.
      const recipients = await loadRecipients(row.share_id);
      const own = recipients
        .filter((item) => item.recipient_email.toLowerCase() === user.email.toLowerCase())
        .map((item) => ({ email: item.recipient_email, permission: item.permission, invitationStatus: item.invitation_status }));
      shares.push({ id: String(share.id), ownerId: String(share.owner_id), encryptedMetadata: share.encrypted_metadata as ShareSummary["encryptedMetadata"], status: share.status as ShareSummary["status"], accessMode: share.access_mode as ShareSummary["accessMode"], expiresAt: share.expires_at ? String(share.expires_at) : null, revision: Number(share.revision), createdAt: String(share.created_at), recipients: own });
    }
    return Response.json({ shares }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
