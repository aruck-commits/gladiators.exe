import { NextResponse } from "next/server";
import { getSupabasePublicConfig } from "@/lib/sharing/config";
import { jsonError, noStoreHeaders, SharingServerError } from "@/lib/sharing/server";
import { getAuthClient } from "@/lib/sharing/supabase";
import { clientRateIdentity, enforceRateLimit, hashRateLimitIdentity } from "@/lib/sharing/rate-limit";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export async function POST(request: Request) {
  try {
    if (!getSupabasePublicConfig()) throw new SharingServerError(503, "CONFIGURATION_REQUIRED", "Account authentication is not configured for this deployment.");
    const body = await request.json() as { email?: unknown; password?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!EMAIL_PATTERN.test(email) || password.length < 8) throw new SharingServerError(400, "INVALID_INPUT", "Use a valid email and at least 8 password characters.");
    enforceRateLimit("auth:signup", `${clientRateIdentity(request)}:${hashRateLimitIdentity(email)}`, 5, 10 * 60_000);

    const origin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/u, "") ?? new URL(request.url).origin;
    const supabase = await getAuthClient();
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/login` } });
    if (error) throw new SharingServerError(400, "SIGNUP_FAILED", "The account could not be created.");

    // When email confirmation is enabled Supabase returns no session until the
    // recipient verifies their address; cookies are written by the SSR client
    // automatically when a session is returned.
    return NextResponse.json({ verificationRequired: !data.session }, { headers: noStoreHeaders() });
  } catch (error) { return jsonError(error); }
}
