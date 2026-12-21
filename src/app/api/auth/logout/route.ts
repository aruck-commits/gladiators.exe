import { NextResponse } from "next/server";
import { getSupabasePublicConfig } from "@/lib/sharing/config";
import { noStoreHeaders } from "@/lib/sharing/server";
import { getAuthClient } from "@/lib/sharing/supabase";

export async function POST() {
  if (getSupabasePublicConfig()) {
    try {
      const supabase = await getAuthClient();
      await supabase.auth.signOut();
    } catch {
      // Local sign-out must still proceed if the provider cannot be reached.
    }
  }
  const response = NextResponse.json({ ok: true }, { headers: noStoreHeaders() });
  // Clear legacy cookies set by earlier builds; current sessions are cleared by the SSR client.
  response.cookies.delete("dpriv_access_token");
  response.cookies.delete("dpriv_refresh_token");
  return response;
}
