import { getUserRole } from "@/features/auth"
import type { Event } from "@/lib/adapters/types"
import { backendError } from "@/lib/server-errors"
import { createServerSupabaseClient } from "@/lib/supabase/server"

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
 * Plain server-side function - not a Server Action, same reasoning as
 * dashboardCounts.ts. Staff-only (admin and manager); RLS scopes every
 * table to the caller's organization, same as the rest of the query layer.
 *
 * `page` must already be a validated positive integer - the caller (the
 * dashboard page) owns parsing/falling back the URL search param. A page
 * past the last one returns an empty `events` array with `totalCount`
 * still reflecting the real total.
 */
export async function getDashboardUpcomingEvents({
  page,
  pageSize = DASHBOARD_UPCOMING_EVENTS_PAGE_SIZE,
}: {
  page: number
  pageSize?: number
}): Promise<DashboardCountsResult<DashboardUpcomingEvents>> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (role !== "admin" && role !== "manager") return { ok: false, error: { type: "forbidden" } }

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
