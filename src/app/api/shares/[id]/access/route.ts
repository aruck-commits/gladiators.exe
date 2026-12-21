import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest } from "@/lib/sharing/server";
import { actorLabelFor, authorizeShare, loadPasswordWrapper, loadShare, logShareEvent, objectForShare } from "@/lib/sharing/share-server";
import { clientRateIdentity, enforceRateLimit } from "@/lib/sharing/rate-limit";

/**
 * Server-mediated read path. Returns only ciphertext after authentication,
 * allowlist, permission, expiry and revocation checks. No storage URL is exposed.
 */
export async function POST(request: NextRequest) {
  try {
    const shareId = shareIdFromRequest(request);
    enforceRateLimit("share:access", `${clientRateIdentity(request)}:${shareId}`, 60, 60_000);
    const share = await loadShare(shareId);
    const access = await authorizeShare(share);
    const encryptedObject = await objectForShare(share);
    const passwordWrapper = share.access_mode === "password" ? await loadPasswordWrapper(shareId) : null;
    await logShareEvent(shareId, "recipient_accessed", access.user?.id ?? null, actorLabelFor(access));
    return Response.json({
      share: {
        id: share.id,
        ownerId: share.owner_id,
        encryptedMetadata: share.encrypted_metadata,
        status: share.status,
        accessMode: share.access_mode,
        expiresAt: share.expires_at,
        revision: share.revision,
        createdAt: share.created_at,
        recipients: [],
      },
      encryptedObject,
      passwordWrapper,
      permission: access.permission,
      recipientEmail: access.recipientEmail,
      watermark: share.watermark,
      classification: share.classification,
    }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
