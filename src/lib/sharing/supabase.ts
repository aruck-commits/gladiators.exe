import "server-only";
import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublicConfig, getSupabaseServerConfig } from "./config";
import { SharingServerError } from "./errors";

/**
 * Server-only Supabase adapters for P1-E secure sharing.
 *
 * - getAdminClient(): service-role client. Bypasses RLS, so it is only ever used
 *   after the calling route has performed its own authorization checks, or for
 *   operations with no user session (activity events, storage objects, invites).
 * - getAuthClient(): request-scoped client backed by the official Supabase SSR
 *   cookie session. Calls carry the signed-in user's JWT, so PostgreSQL RLS
 *   policies apply in depth.
 *
 * The service-role key must never be imported into a Client Component. Every
 * module that imports this file is transitively server-only.
 */

const adminClients = new Map<string, SupabaseClient>();

export function getAdminClient(): SupabaseClient {
  const config = getSupabaseServerConfig();
  if (!config) throw new SharingServerError(503, "CONFIGURATION_REQUIRED", "Secure sharing is not configured for this deployment.");
  const cacheKey = `${config.url}:${config.serviceRoleKey}`;
  const existing = adminClients.get(cacheKey);
  if (existing) return existing;
  const client = createClient(config.url, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  adminClients.set(cacheKey, client);
  return client;
}

export async function getAuthClient(): Promise<SupabaseClient> {
  const config = getSupabasePublicConfig();
  if (!config) throw new SharingServerError(503, "CONFIGURATION_REQUIRED", "Account authentication is not configured for this deployment.");
  const store = await cookies();
  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (cookiesToSet) => {
        try {
          for (const { name, value, options } of cookiesToSet) store.set(name, value, options);
        } catch {
          // Server Components cannot write cookies. Every sharing caller that needs
          // to persist a session is a Route Handler, where this succeeds.
        }
      },
    },
  });
}
