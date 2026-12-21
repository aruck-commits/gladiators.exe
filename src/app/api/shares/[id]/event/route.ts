import type { NextRequest } from "next/server";
import { jsonError, noStoreHeaders, shareIdFromRequest } from "@/lib/sharing/server";
import { actorLabelFor, authorizeShare, loadShare, logShareEvent } from "@/lib/sharing/share-server";
import { clientRateIdentity, enforceRateLimit } from "@/lib/sharing/rate-limit";

const allowed = new Set(["recipient_viewed", "recipient_downloaded"]);

export async function POST(request: NextRequest) {
  try {
    const id = shareIdFromRequest(request);
    enforceRateLimit("share:event", `${clientRateIdentity(request)}:${id}`, 120, 60_000);
    const share = await loadShare(id);
    const body = await request.json() as { eventType?: unknown };
    const eventType = typeof body.eventType === "string" ? body.eventType : "";
    if (!allowed.has(eventType)) return Response.json({ error: "Unsupported event", code: "INVALID_EVENT" }, { status: 400, headers: noStoreHeaders() });
    const access = await authorizeShare(share);
    await logShareEvent(id, eventType, access.user?.id ?? null, actorLabelFor(access));
    return Response.json({ ok: true }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
