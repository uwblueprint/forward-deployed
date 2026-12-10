import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError, type BackendError } from "@/lib/server-errors"
import { isStaffRole } from "@/lib/roles"

export type StaffContext = {
  supabase: SupabaseClient<Database>
  userId: string
  organizationId: string
}

export type StaffContextError = { type: "unauthenticated" } | { type: "forbidden" } | BackendError

/**
 * The caller's organization, if they're staff there (admin or manager,
 * matching the events RLS). Organization isolation rests on this: events and
 * their files always go to the caller's own organization, never one taken
 * from input. RLS enforces the same rule underneath.
 */
export async function requireEventStaff(
  context: string
): Promise<{ ok: true; data: StaffContext } | { ok: false; error: StaffContextError }> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: membership, error } = await supabase
    .from("memberships")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .maybeSingle()
  if (error) return { ok: false, error: backendError(context, error) }
  if (!isStaffRole(membership?.role)) return { ok: false, error: { type: "forbidden" } }
  return { ok: true, data: { supabase, userId: user.id, organizationId: membership.organization_id } }
}
