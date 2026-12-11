import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * A Supabase client for the browser. It keeps the session in cookies, so it
 * shares it with `createServerSupabaseClient` (use that one on the server).
 */
export function createBrowserSupabaseClient() {
  const { url, anonKey } = getSupabaseEnv();

  return createBrowserClient<Database>(url, anonKey);
}
