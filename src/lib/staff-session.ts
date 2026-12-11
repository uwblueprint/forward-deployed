import type { SupabaseClient } from "@supabase/supabase-js"

import type { Result } from "@/lib/result"
import { isStaffRole, type StaffRole } from "@/lib/roles"
import { backendError, type BackendError } from "@/lib/server-errors"
import type { Database } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { getUserRole } from "@/lib/user-role"

/**
 * The request's client and user, once the caller is signed in as staff
 * (admin or manager, by getUserRole). A failed role lookup reads as forbidden.
 */
export async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }
  return { ok: true as const, supabase, user, role }
}

export type StaffMembership = {
  supabase: SupabaseClient<Database>
  userId: string
  organizationId: string
  role: StaffRole
}

export type StaffMembershipError = { type: "unauthenticated" } | { type: "forbidden" } | BackendError

/**
 * The caller's organization, if they're staff there (admin or manager, by
 * their membership row). Unlike staffSession, a failed lookup is a backend
 * error. Organization isolation rests on this: what staff write goes to their
 * own organization, never one taken from input. RLS enforces the same rule
 * underneath.
 */
export async function requireStaffMembership(context: string): Promise<Result<StaffMembership, StaffMembershipError>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: membership, error } = await supabase
    .from("memberships")
    .select("organization_id, role")
    .eq("user_id", user.id)
    .maybeSingle()
  if (error) return { ok: false, error: backendError(context, error) }
  if (!isStaffRole(membership?.role)) return { ok: false, error: { type: "forbidden" } }
  return { ok: true, data: { supabase, userId: user.id, organizationId: membership.organization_id, role: membership.role } }
}
