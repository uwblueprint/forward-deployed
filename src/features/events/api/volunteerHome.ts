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
  /** Where the volunteer said they are, for the "near you" link. */
  location: string | null
  /** Events they are signed up for that haven't ended, soonest first. */
  upcoming: Event[]
  /** Published events they could still join and haven't, soonest first. */
  discover: Event[]
  /** Event length summed over signups marked attended - the same rule staff see (docs/role-model.md). */
  hours: number
  eventsCompleted: number
}

// registration_count is a computed column, so it has to be asked for by name.
const EVENT_COLUMNS = "*, registration_count"
const HOUR_MS = 60 * 60 * 1000

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component, Server Action, or Route Handler; do not add "use server" here.
 *
 * Everything the volunteer home page shows, in three reads. RLS decides what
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

  const [volunteerResult, eventsResult] = await Promise.all([
    supabase.from("volunteers").select("id, status, location").eq("user_id", user.id).maybeSingle(),
    supabase.from("events").select(EVENT_COLUMNS).order("starts_at"),
  ])

  const failed = volunteerResult.error ?? eventsResult.error
  if (failed) {
    return { ok: false, error: backendError("events/volunteerHome", failed) }
  }

  const volunteer = volunteerResult.data
  const events = eventsResult.data ?? []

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
  const byEventId = new Map(registrations.map((registration) => [registration.event_id, registration]))
  const upcoming: Event[] = []
  const discover: Event[] = []
  let hours = 0
  let eventsCompleted = 0

  for (const event of events) {
    const registration = byEventId.get(event.id)
    const state = deriveEventState(event, at)

    if (registration?.status === "registered") {
      if (registration.attendance_status === "attended") {
        hours += (Date.parse(event.ends_at) - Date.parse(event.starts_at)) / HOUR_MS
        eventsCompleted += 1
      }
      if (event.status === "published" && state.phase !== "ended") upcoming.push(event)
      continue
    }

    // A cancelled signup can be taken up again, so the event is offered like any other.
    if (state.registration === "open") discover.push(event)
  }

  return {
    ok: true,
    data: {
      volunteerStatus: volunteer?.status ?? null,
      location: volunteer?.location?.trim() || null,
      upcoming,
      discover,
      hours,
      eventsCompleted,
    },
  }
}
