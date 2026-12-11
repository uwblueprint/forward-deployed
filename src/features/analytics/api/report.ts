import { creditedHours } from "@/lib/hours"
import type { Result } from "@/lib/result"
import { backendError } from "@/lib/server-errors"
import { staffSession } from "@/lib/staff-session"
import { allRows } from "@/lib/supabase/all-rows"

export type AnalyticsReportError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "backend"; message: string }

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
  /** Credited hours (creditedHours) summed over this event's attended signups. */
  volunteerHours: number
}

export interface AnalyticsReport {
  completedEvents: CompletedEventRow[]
  /** Approved volunteers, the same number the dashboard shows. */
  registeredVolunteers: number
  /** Credited hours of every attended signup, for the completed events listed. */
  volunteerHours: number
}

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component or Route Handler; do not add "use server" here.
 *
 * Staff-only (admin and manager). RLS scopes every table to the caller's
 * organization.
 */
export async function getAnalyticsReport(): Promise<Result<AnalyticsReport, AnalyticsReportError>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  const [events, volunteers, attendance] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from("events")
        .select("id, title, starts_at, ends_at, location, capacity, registration_count")
        .eq("status", "completed")
        .order("starts_at", { ascending: false })
        .order("id")
        .range(from, to)
    ),
    supabase.from("volunteers").select("id", { count: "exact", head: true }).eq("status", "approved"),
    allRows((from, to) =>
      supabase
        .from("registrations")
        .select("event_id, hours, attendance_status")
        .eq("status", "registered")
        .eq("attendance_status", "attended")
        .order("id")
        .range(from, to)
    ),
  ])

  const failed = events.error ?? volunteers.error ?? attendance.error
  if (failed) return { ok: false, error: backendError("analytics/report", failed) }

  const completedEvents: CompletedEventRow[] = events.data.map(({ registration_count, ...event }) => ({
    ...event,
    registered: registration_count ?? 0,
    attended: 0,
    volunteerHours: 0,
  }))
  const byId = new Map(completedEvents.map((event) => [event.id, event]))
  for (const signup of attendance.data) {
    // Signups for events that aren't completed are outside this report.
    const event = byId.get(signup.event_id)
    if (!event) continue
    event.attended += 1
    event.volunteerHours += creditedHours({ ...signup, starts_at: event.starts_at, ends_at: event.ends_at })
  }
  // Summed over the events listed, so the total matches the table and the export.
  const volunteerHours = completedEvents.reduce((total, event) => total + event.volunteerHours, 0)

  return { ok: true, data: { completedEvents, registeredVolunteers: volunteers.count ?? 0, volunteerHours } }
}
