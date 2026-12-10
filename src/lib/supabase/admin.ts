import "server-only"

import { createClient } from "@supabase/supabase-js"

import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"

/**
 * A Supabase client with the project's secret key: it bypasses Row Level
 * Security and every storage policy. Server-only (the import above fails the
 * build if a Client Component pulls this file in); never pass it, or anything
 * it returns unfiltered, to the browser. Use it only for work no signed-in
 * user's own client may do, e.g. removing the files of an account that was
 * just deleted. Create one per use; it keeps no session.
 */
export function createSecretSupabaseClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY
  if (!secretKey) {
    throw new Error("Missing required environment variable: SUPABASE_SECRET_KEY")
  }
  const { url } = getSupabaseEnv()
  return createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
