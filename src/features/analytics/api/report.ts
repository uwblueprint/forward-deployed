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
  /** Event length summed over signups marked attended (docs/role-model.md), for the completed events listed. */
  volunteerHours: number
}

const HOUR_MS = 60 * 60 * 1000
// max_rows in supabase/config.toml.
const PAGE_SIZE = 1000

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
        .select("event_id")
        .eq("status", "registered")
        .eq("attendance_status", "attended")
        .order("id")
        .range(from, to)
    ),
  ])

  const failed = events.error ?? volunteers.error ?? attendance.error
  if (failed) return { ok: false, error: backendError("analytics/report", failed) }

  const attendedByEvent = new Map<string, number>()
  for (const row of attendance.data) {
    attendedByEvent.set(row.event_id, (attendedByEvent.get(row.event_id) ?? 0) + 1)
  }

  const completedEvents = events.data.map(({ registration_count, ...event }) => ({
    ...event,
    registered: registration_count ?? 0,
    attended: attendedByEvent.get(event.id) ?? 0,
  }))
  // Summed over the events listed, so the total matches the table and the export.
  const volunteerHours = completedEvents.reduce(
    (total, event) => total + (event.attended * (Date.parse(event.ends_at) - Date.parse(event.starts_at))) / HOUR_MS,
    0
  )

  return { ok: true, data: { completedEvents, registeredVolunteers: volunteers.count ?? 0, volunteerHours } }
}

type PageError = { code: string; message: string }

/**
 * Reads every row of a query, a page at a time. The API returns at most
 * PAGE_SIZE rows per request and cuts the rest off without an error, which
 * would quietly lower the totals.
 */
async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PageError | null }>
): Promise<{ data: T[]; error: PageError | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1)
    if (error) return { data: [], error }
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null }
  }
}
