import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError, type BackendError } from "@/lib/server-errors"
import type { Database } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"

/** A failed parse as the `validation` error these functions return. */
export function validationFailure(error: z.ZodError) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: z.flattenError(error).fieldErrors } }
}

/** The caller's session, for admins and managers only. */
export async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }

  return { ok: true as const, supabase, user, role }
}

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
