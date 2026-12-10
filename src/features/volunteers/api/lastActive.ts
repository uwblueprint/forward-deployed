import { getUserRole } from "@/features/auth"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"

import type { VolunteerDetailsError } from "./volunteerDetails"

/** Each volunteer's "Last Active": the start of the latest event they attended, or null for never. */
export type LastActiveByVolunteer = Record<string, string | null>

/**
 * Plain server-side function - not a Server Action.
 *
 * Staff-only. "Last Active" for the given volunteers, or for every volunteer
 * in the caller's organization when `volunteerIds` is left out. It is the
 * database's public.volunteer_last_active: the latest event each one was
 * marked attended at. Volunteers of another organization are left out.
 */
export async function getVolunteersLastActive(
  volunteerIds?: string[]
): Promise<Result<LastActiveByVolunteer, VolunteerDetailsError>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }
  if (!isStaffRole(await getUserRole(user))) return { ok: false, error: { type: "forbidden" } }

  const { data, error } = await supabase.rpc(
    "volunteer_last_active",
    volunteerIds ? { target_volunteer_ids: volunteerIds } : {}
  )
  if (error) return { ok: false, error: backendError("volunteers/lastActive", error) }

  const byVolunteer: LastActiveByVolunteer = {}
  for (const row of data ?? []) byVolunteer[row.volunteer_id] = row.last_active ?? null
  return { ok: true, data: byVolunteer }
}
