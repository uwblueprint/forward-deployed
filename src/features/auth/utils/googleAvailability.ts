import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Whether this Supabase project has Google sign-in turned on, from its public
 * auth settings. Starting the flow when it is off sends the browser to a page of
 * raw JSON ("provider is not enabled"), which is what a local stack does.
 *
 * Answers `true` when the settings can't be read: a failed check should not
 * block a sign-in that may well work.
 */
export async function isGoogleSignInAvailable(): Promise<boolean> {
  try {
    const { url, anonKey } = getSupabaseEnv();
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: anonKey },
    });
    if (!response.ok) return true;
    const settings: { external?: { google?: boolean } } = await response.json();
    return settings.external?.google !== false;
  } catch {
    return true;
  }
}
