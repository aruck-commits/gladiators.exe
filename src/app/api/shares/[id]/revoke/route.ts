import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest, SharingServerError } from "@/lib/sharing/server";
import { loadShare, requireOwner, logShareEvent } from "@/lib/sharing/share-server";
import { getAdminClient } from "@/lib/sharing/supabase";

export async function POST(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    const share = await loadShare(id);
    const user = await requireOwner(share);
    const { error } = await getAdminClient().from("shares").update({ status: "revoked" }).eq("id", id);
    if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The share could not be revoked.");
    await logShareEvent(id, "share_revoked", user.id, "Owner");
    return Response.json({ ok: true }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
