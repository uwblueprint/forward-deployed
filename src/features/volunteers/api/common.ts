import type { SupabaseClient } from "@supabase/supabase-js"

import type { Result } from "@/lib/result"
import { backendError, type BackendError } from "@/lib/server-errors"
import type { Database } from "@/lib/supabase/database.types"

/** The signed-in user's volunteer profile id, or `no-profile` before onboarding has made one. */
export async function myVolunteerId(
  supabase: SupabaseClient<Database>,
  userId: string,
  context: string
): Promise<Result<string, { type: "no-profile" } | BackendError>> {
  const { data, error } = await supabase.from("volunteers").select("id").eq("user_id", userId).maybeSingle()
  if (error) return { ok: false, error: backendError(context, error) }
  if (!data) return { ok: false, error: { type: "no-profile" } }
  return { ok: true, data: data.id }
}
