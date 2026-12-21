import { NextResponse } from "next/server";
import { getSupabasePublicConfig } from "@/lib/sharing/config";
import { jsonError, noStoreHeaders, SharingServerError } from "@/lib/sharing/server";
import { getAuthClient } from "@/lib/sharing/supabase";
import { clientRateIdentity, enforceRateLimit, hashRateLimitIdentity } from "@/lib/sharing/rate-limit";

export async function POST(request: Request) {
  try {
    if (!getSupabasePublicConfig()) throw new SharingServerError(503, "CONFIGURATION_REQUIRED", "Account authentication is not configured for this deployment.");
    const body = await request.json() as { email?: unknown; password?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) throw new SharingServerError(400, "INVALID_INPUT", "Email and password are required.");
    enforceRateLimit("auth:login", `${clientRateIdentity(request)}:${hashRateLimitIdentity(email)}`, 10, 5 * 60_000);

    const supabase = await getAuthClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) throw new SharingServerError(401, "AUTH_FAILED", "The email or password is incorrect.");

    return NextResponse.json(
      { user: { id: data.user.id, email: data.user.email ?? email, emailConfirmed: Boolean(data.user.email_confirmed_at) }, configured: true },
      { headers: noStoreHeaders() },
    );
  } catch (error) { return jsonError(error); }
}
