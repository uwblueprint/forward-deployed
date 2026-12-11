import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * A Supabase client for the server (Server Components, Server Actions, Route
 * Handlers) on the request's cookies. Create one per request; never reuse it.
 * A Server Component can read the session but not refresh its cookie (see
 * `setAll`). For any authorization decision use `auth.getUser()`, which checks
 * the session with Supabase; `getSession()` trusts the cookie unverified.
 */
export async function createServerSupabaseClient() {
  // Forces this call to be treated as request-time under Cache Components,
  // since it reads per-request auth state that must never be cached.
  await connection();
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // A Server Component may not write cookies. Safe to ignore: a Server
          // Action, Route Handler or the proxy refreshes the session instead.
        }
      },
    },
  });
}
