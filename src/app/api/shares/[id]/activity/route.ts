import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest, SharingServerError } from "@/lib/sharing/server";
import { loadShare, requireOwner } from "@/lib/sharing/share-server";
import { getAdminClient } from "@/lib/sharing/supabase";

export async function GET(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    const share = await loadShare(id);
    await requireOwner(share);
    const { data, error } = await getAdminClient().from("share_events").select("id,event_type,actor_label,created_at").eq("share_id", id).order("created_at", { ascending: false }).limit(200);
    if (error) throw new SharingServerError(502, "SUPABASE_REQUEST_FAILED", "The sharing service could not complete that operation.");
    const events = (data ?? []) as Array<{ id: string; event_type: string; actor_label: string | null; created_at: string }>;
    return Response.json({ events: events.map((event) => ({ id: event.id, eventType: event.event_type, actorLabel: event.actor_label, createdAt: event.created_at })) }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
