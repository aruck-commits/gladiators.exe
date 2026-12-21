import { getSupabasePublicConfig } from "@/lib/sharing/config";
import { getCurrentUser, jsonError, noStoreHeaders } from "@/lib/sharing/server";

export async function GET() {
  try {
    if (!getSupabasePublicConfig()) return Response.json({ configured: false, user: null }, { headers: noStoreHeaders() });
    const user = await getCurrentUser();
    return Response.json(
      { configured: true, user: user ? { id: user.id, email: user.email, emailConfirmed: Boolean(user.email_confirmed_at) } : null },
      { headers: noStoreHeaders() },
    );
  } catch (error) { return jsonError(error); }
}
