import { createServerSupabaseClient } from "./server"

/**
 * The request's Supabase client and whoever is signed in (null when nobody is).
 * Server-side functions start here, then decide what a missing user means for them.
 */
export async function getSession() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
}
