import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest, SharingServerError, uploadEncryptedObject, SHARE_BUCKET } from "@/lib/sharing/server";
import { actorLabelFor, loadShare, logShareEvent, recordVersion, requirePermission } from "@/lib/sharing/share-server";
import { getAdminClient } from "@/lib/sharing/supabase";
import { enforceRateLimit, hashRateLimitIdentity } from "@/lib/sharing/rate-limit";

/**
 * Saves an encrypted revision. Authorization is server-side (OWNER or EDITOR);
 * the database update is conditioned on the expected revision so concurrent
 * editors cannot silently overwrite each other.
 */
export async function PUT(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    const share = await loadShare(id);
    const access = await requirePermission(share, ["OWNER", "EDITOR"]);
    enforceRateLimit("content:update", hashRateLimitIdentity(access.user.id), 30, 60_000);

    const body = await request.json() as { encryptedObject?: unknown; expectedRevision?: unknown };
    const encryptedObject = body.encryptedObject as { algorithm?: unknown; iv?: unknown; ciphertext?: unknown; aad?: unknown; contentType?: unknown } | null;
    if (!encryptedObject || encryptedObject.algorithm !== "AES-256-GCM"
      || typeof encryptedObject.iv !== "string" || encryptedObject.iv.length === 0 || encryptedObject.iv.length > 64
      || typeof encryptedObject.ciphertext !== "string" || encryptedObject.ciphertext.length === 0 || encryptedObject.ciphertext.length > 16 * 1024 * 1024
      || typeof encryptedObject.aad !== "string" || encryptedObject.aad.length === 0 || encryptedObject.aad.length > 512
      || !["text/plain", "text/markdown"].includes(String(encryptedObject.contentType))) {
      throw new SharingServerError(400, "INVALID_SHARE_OBJECT", "The encrypted revision is invalid.");
    }
    if (!Number.isInteger(body.expectedRevision) || body.expectedRevision !== share.revision) {
      throw new SharingServerError(409, "SHARE_CONFLICT", "This shared document changed elsewhere. Reload before editing.");
    }

    const nextRevision = share.revision + 1;
    const objectPath = `${id}/${nextRevision}.json`;
    const admin = getAdminClient();
    await uploadEncryptedObject(objectPath, JSON.stringify(encryptedObject));

    // Condition the row update on the current revision (optimistic concurrency).
    const { data: updated, error: updateError } = await admin.from("shares")
      .update({ object_path: objectPath, revision: nextRevision, document_version: nextRevision })
      .eq("id", id)
      .eq("revision", share.revision)
      .select("revision");
    if (updateError) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The shared revision could not be saved.");
    if (!updated || updated.length === 0) {
      await admin.storage.from(SHARE_BUCKET).remove([objectPath]).then(() => undefined, () => undefined);
      throw new SharingServerError(409, "SHARE_CONFLICT", "This shared document changed elsewhere. Reload before editing.");
    }

    await recordVersion(id, objectPath, nextRevision);
    await logShareEvent(id, "recipient_edited", access.user.id, actorLabelFor(access));
    return Response.json({ revision: nextRevision }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
