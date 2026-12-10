import { getUserRole } from "@/features/auth"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"

import { capacityState } from "../utils/capacity"

export type DashboardCountsError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "backend"; message: string }

export type DashboardCountsResult<T> = Result<T, DashboardCountsError>

export interface DashboardCounts {
  totalVolunteers: number
  pendingApplications: number
  upcomingEvents: number
  /** Every event in any state, so "no events yet" doesn't fire for an organization with only past or draft ones. */
  totalEvents: number
  nearFullEvents: number
}

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager). RLS scopes every table to the caller's
 * organization, same as the rest of the query layer - see events.ts's doc
 * comment.
 */
export async function getDashboardCounts(): Promise<DashboardCountsResult<DashboardCounts>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  const nowIso = new Date().toISOString()

  const [volunteers, applications, events, allEvents] = await Promise.all([
    supabase.from("volunteers").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("events")
      .select("capacity, registration_count")
      .eq("status", "published")
      .gt("starts_at", nowIso),
    supabase.from("events").select("id", { count: "exact", head: true }),
  ])

  const failed = volunteers.error ?? applications.error ?? events.error ?? allEvents.error
  if (failed) return { ok: false, error: backendError("dashboard/dashboardCounts", failed) }

  const upcomingEvents = events.data ?? []
  // Near full includes events already full or over capacity.
  const nearFullEvents = upcomingEvents.filter((event) => {
    const state = capacityState(event)
    return state === "near-full" || state === "full"
  }).length

  return {
    ok: true,
    data: {
      totalVolunteers: volunteers.count ?? 0,
      pendingApplications: applications.count ?? 0,
      upcomingEvents: upcomingEvents.length,
      totalEvents: allEvents.count ?? 0,
      nearFullEvents,
    },
  }
}
