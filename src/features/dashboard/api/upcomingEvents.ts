import type { Event } from "@/lib/adapters/types"
import { backendError } from "@/lib/server-errors"
import { staffSession } from "@/lib/staff-session"

import type { DashboardCountsResult } from "./dashboardCounts"

export type UpcomingEvent = Pick<
  Event,
  "id" | "title" | "starts_at" | "ends_at" | "location" | "capacity" | "registration_count" | "cover_image_path"
>

export interface DashboardUpcomingEvents {
  events: UpcomingEvent[]
  page: number
  pageSize: number
  totalCount: number
}

export const DASHBOARD_UPCOMING_EVENTS_PAGE_SIZE = 5

/**
 * Plain server-side function, staff-only, like dashboardCounts.ts.
 *
 * `page` must already be a validated positive integer (the dashboard page
 * parses the URL's). A page past the last one returns no `events`, with
 * `totalCount` still the real total.
 */
export async function getDashboardUpcomingEvents({
  page,
  pageSize = DASHBOARD_UPCOMING_EVENTS_PAGE_SIZE,
}: {
  page: number
  pageSize?: number
}): Promise<DashboardCountsResult<DashboardUpcomingEvents>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  const nowIso = new Date().toISOString()
  const offset = (page - 1) * pageSize

  const { data, error, count } = await supabase
    .from("events")
    .select("id, title, starts_at, ends_at, location, capacity, registration_count, cover_image_path", { count: "exact" })
    .eq("status", "published")
    .gt("starts_at", nowIso)
    .order("starts_at")
    .range(offset, offset + pageSize - 1)

  if (error) {
    // A page past the last row: PostgREST reports this as an error instead
    // of an empty page, so fetch the total separately to still report it.
    if (error.code === "PGRST103") {
      const { count: totalCount, error: countError } = await supabase
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("status", "published")
        .gt("starts_at", nowIso)

      if (countError) return { ok: false, error: backendError("dashboard/upcomingEvents", countError) }

      return { ok: true, data: { events: [], page, pageSize, totalCount: totalCount ?? 0 } }
    }
    return { ok: false, error: backendError("dashboard/upcomingEvents", error) }
  }

  return {
    ok: true,
    data: {
      events: data ?? [],
      page,
      pageSize,
      totalCount: count ?? 0,
    },
  }
}
