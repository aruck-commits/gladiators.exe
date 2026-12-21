import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest, SharingServerError } from "@/lib/sharing/server";
import { actorLabelFor, loadShare, logShareEvent, requirePermission } from "@/lib/sharing/share-server";
import { getAdminClient } from "@/lib/sharing/supabase";
import { enforceRateLimit, hashRateLimitIdentity } from "@/lib/sharing/rate-limit";

export async function GET(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    const share = await loadShare(id);
    await requirePermission(share, ["OWNER", "COMMENTER", "EDITOR"]);
    const { data, error } = await getAdminClient().from("share_comments").select("id,encrypted_content,author_label,revision,created_at").eq("share_id", id).order("created_at", { ascending: true });
    if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The sharing service could not complete that operation.");
    return Response.json({ comments: data ?? [] }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    const share = await loadShare(id);
    const access = await requirePermission(share, ["OWNER", "COMMENTER", "EDITOR"]);
    enforceRateLimit("comment:create", hashRateLimitIdentity(access.user.id), 30, 60_000);
    const body = await request.json() as { id?: unknown; encryptedContent?: unknown };
    const commentId = typeof body.id === "string" ? body.id : "";
    const envelope = body.encryptedContent as { algorithm?: unknown; iv?: unknown; ciphertext?: unknown; aad?: unknown } | null;
    if (!/^[A-Za-z0-9_-]{16,128}$/u.test(commentId)
      || !envelope || envelope.algorithm !== "AES-256-GCM"
      || typeof envelope.iv !== "string" || typeof envelope.ciphertext !== "string" || typeof envelope.aad !== "string"
      || envelope.ciphertext.length === 0 || envelope.ciphertext.length > 256 * 1024
      || envelope.aad !== `dpriv:share:${id}:comment:${commentId}:1`) {
      throw new SharingServerError(400, "INVALID_COMMENT", "The encrypted comment is invalid.");
    }
    const accessLabel = actorLabelFor(access);
    const { error } = await getAdminClient().from("share_comments").insert({
      id: commentId,
      share_id: id,
      author_id: access.user.id,
      author_label: accessLabel,
      encrypted_content: envelope,
      revision: 1,
    });
    if (error?.code === "23505") throw new SharingServerError(409, "COMMENT_CONFLICT", "That comment already exists.");
    if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The comment could not be saved.");
    await logShareEvent(id, "comment_added", access.user.id, accessLabel);
    return Response.json({ ok: true }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
