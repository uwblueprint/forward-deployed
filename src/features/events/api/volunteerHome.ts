import type { Event } from "@/lib/adapters/types"
import type { Enums } from "@/lib/supabase/database.types"
import { createServerSupabaseClient } from "@/lib/supabase/server"
import { backendError } from "@/lib/server-errors"

import { deriveEventState } from "../utils/eventState"

export type VolunteerHomeError = { type: "unauthenticated" } | { type: "backend"; message: string }

export type VolunteerHomeResult<T> = { ok: true; data: T } | { ok: false; error: VolunteerHomeError }

export interface VolunteerHome {
  /** Null before onboarding: someone with no profile can still browse. */
  volunteerStatus: Enums<"volunteer_status"> | null
  /** Events they are signed up for that haven't ended, soonest first. */
  upcoming: Event[]
  /** Published events they could still join and haven't, soonest first. */
  discover: Event[]
  /** Event length summed over signups marked attended - the same rule staff see (docs/role-model.md). */
  hours: number
  eventsAttended: number
}

// registration_count is a computed column, so it has to be asked for by name.
const EVENT_COLUMNS = "*, registration_count"
const HOUR_MS = 60 * 60 * 1000
// Open events read for the Discover row. Full ones are dropped afterwards, so read a few extra.
const DISCOVER_FETCH = 24

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component, Server Action, or Route Handler; do not add "use server" here.
 *
 * Everything the volunteer home page shows, in four small reads. RLS decides what
 * comes back: a volunteer sees published events plus the ones they signed up
 * for, and only their own signups.
 */
export async function getVolunteerHome(now?: number): Promise<VolunteerHomeResult<VolunteerHome>> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data: volunteer, error: volunteerError } = await supabase
    .from("volunteers")
    .select("id, status")
    .eq("user_id", user.id)
    .maybeSingle()
  if (volunteerError) {
    return { ok: false, error: backendError("events/volunteerHome", volunteerError) }
  }

  let registrations: { status: Enums<"registration_status">; attendance_status: string | null; event_id: string }[] = []
  if (volunteer) {
    const { data, error } = await supabase
      .from("registrations")
      .select("status, attendance_status, event_id")
      .eq("volunteer_id", volunteer.id)
    if (error) {
      return { ok: false, error: backendError("events/volunteerHome", error) }
    }
    registrations = data ?? []
  }

  // Read the clock only after the request-bound reads above (Cache Components).
  const at = now ?? Date.now()
  const mine = new Map(
    registrations.filter((registration) => registration.status === "registered").map((r) => [r.event_id, r])
  )

  // Two bounded reads instead of every event: the volunteer's own, and the next few open ones.
  const [mineResult, openResult] = await Promise.all([
    mine.size > 0
      ? supabase.from("events").select(EVENT_COLUMNS).in("id", [...mine.keys()]).order("starts_at")
      : { data: [] as Event[], error: null },
    supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("status", "published")
      .gt("starts_at", new Date(at).toISOString())
      .order("starts_at")
      .limit(DISCOVER_FETCH + mine.size),
  ])
  const failed = mineResult.error ?? openResult.error
  if (failed) {
    return { ok: false, error: backendError("events/volunteerHome", failed) }
  }

  const upcoming: Event[] = []
  let hours = 0
  let eventsAttended = 0
  for (const event of mineResult.data ?? []) {
    // The staff rule (docs/role-model.md): still signed up and marked attended, whatever the event's status.
    if (mine.get(event.id)?.attendance_status === "attended") {
      hours += (Date.parse(event.ends_at) - Date.parse(event.starts_at)) / HOUR_MS
      eventsAttended += 1
    }
    if (event.status === "published" && deriveEventState(event, at).phase !== "ended") upcoming.push(event)
  }

  // A cancelled signup can be taken up again, so that event is offered like any other.
  const discover = (openResult.data ?? [])
    .filter((event) => !mine.has(event.id) && deriveEventState(event, at).registration === "open")
    .slice(0, DISCOVER_FETCH)

  return {
    ok: true,
    data: {
      volunteerStatus: volunteer?.status ?? null,
      upcoming,
      discover,
      hours,
      eventsAttended,
    },
  }
}
