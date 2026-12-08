import { getUserRole } from "@/features/auth"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { backendError } from "@/lib/server-errors"

export type AnalyticsReportError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "backend"; message: string }

export type AnalyticsReportResult<T> = { ok: true; data: T } | { ok: false; error: AnalyticsReportError }

export interface CompletedEventRow {
  id: string
  title: string
  starts_at: string
  ends_at: string
  location: string | null
  capacity: number | null
  /** Volunteers still signed up when the event was completed. */
  registered: number
  /** Of those, how many staff marked as attended. */
  attended: number
}

export interface AnalyticsReport {
  completedEvents: CompletedEventRow[]
  /** Approved volunteers, the same number the dashboard shows. */
  registeredVolunteers: number
  /** Event length summed over signups marked attended - the rule in docs/role-model.md. */
  volunteerHours: number
}

const HOUR_MS = 60 * 60 * 1000

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component or Route Handler; do not add "use server" here.
 *
 * Staff-only (admin and manager). RLS scopes every table to the caller's
 * organization.
 */
export async function getAnalyticsReport(): Promise<AnalyticsReportResult<AnalyticsReport>> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (role !== "admin" && role !== "manager") return { ok: false, error: { type: "forbidden" } }

  const [events, volunteers, attendance] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, starts_at, ends_at, location, capacity, registration_count")
      .eq("status", "completed")
      .order("starts_at", { ascending: false }),
    supabase.from("volunteers").select("id", { count: "exact", head: true }).eq("status", "approved"),
    supabase
      .from("registrations")
      .select("event_id, events(starts_at, ends_at)")
      .eq("status", "registered")
      .eq("attendance_status", "attended"),
  ])

  const failed = events.error ?? volunteers.error ?? attendance.error
  if (failed) return { ok: false, error: backendError("analytics/report", failed) }

  const attendedByEvent = new Map<string, number>()
  let volunteerHours = 0
  for (const row of attendance.data ?? []) {
    attendedByEvent.set(row.event_id, (attendedByEvent.get(row.event_id) ?? 0) + 1)
    if (row.events) {
      volunteerHours += (Date.parse(row.events.ends_at) - Date.parse(row.events.starts_at)) / HOUR_MS
    }
  }

  return {
    ok: true,
    data: {
      completedEvents: (events.data ?? []).map(({ registration_count, ...event }) => ({
        ...event,
        registered: registration_count ?? 0,
        attended: attendedByEvent.get(event.id) ?? 0,
      })),
      registeredVolunteers: volunteers.count ?? 0,
      volunteerHours,
    },
  }
}
