import { getUserRole } from "@/features/auth"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"

export type DashboardCountsError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "backend"; message: string }

export type DashboardCountsResult<T> = Result<T, DashboardCountsError>

export interface DashboardCounts {
  totalVolunteers: number
  pendingApplications: number
  upcomingEvents: number
  nearFullEvents: number
}

// An upcoming event is "near full" once this many spots or fewer remain,
// including already-full or over-capacity events.
const NEAR_FULL_THRESHOLD = 2

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager). RLS scopes every table to the caller's
 * organization, same as the rest of the query layer - see events.ts's doc
 * comment. No page reads this yet (FOR-108 is backend-only).
 */
export async function getDashboardCounts(): Promise<DashboardCountsResult<DashboardCounts>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  const nowIso = new Date().toISOString()

  const [volunteers, applications, events] = await Promise.all([
    supabase.from("volunteers").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("events")
      .select("capacity, registration_count")
      .eq("status", "published")
      .gt("starts_at", nowIso),
  ])

  const failed = volunteers.error ?? applications.error ?? events.error
  if (failed) return { ok: false, error: backendError("dashboard/dashboardCounts", failed) }

  const upcomingEvents = events.data ?? []
  const nearFullEvents = upcomingEvents.filter(
    (event) => event.capacity !== null && event.capacity - (event.registration_count ?? 0) <= NEAR_FULL_THRESHOLD
  ).length

  return {
    ok: true,
    data: {
      totalVolunteers: volunteers.count ?? 0,
      pendingApplications: applications.count ?? 0,
      upcomingEvents: upcomingEvents.length,
      nearFullEvents,
    },
  }
}
