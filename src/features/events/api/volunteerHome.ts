import type { Event } from "@/lib/adapters/types"
import { creditedHours } from "@/lib/hours"
import type { Enums } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"

import { deriveEventState } from "../utils/eventState"

export type VolunteerHomeError = { type: "unauthenticated" } | { type: "backend"; message: string }

export type VolunteerHomeResult<T> = Result<T, VolunteerHomeError>

export interface VolunteerHome {
  /** Null before onboarding: someone with no profile can still browse. */
  volunteerStatus: Enums<"volunteer_status"> | null
  /** Events they are signed up for (or waiting on, or turned down for) that haven't ended, soonest first. */
  upcoming: Event[]
  /** Events in `upcoming` whose sign-up waits for staff: in review, or on the waitlist. */
  pending: string[]
  /** Events in `upcoming` whose sign-up staff turned down. */
  rejected: string[]
  /** Published events they could still join and haven't asked to, soonest first. */
  discover: Event[]
  /** Credited hours over signups marked attended (creditedHours, the rule staff and event_impact use). */
  hours: number
  eventsAttended: number
  /** volunteers.avatar_path, for the Impact card's photo. */
  avatarPath: string | null
  /** The one-line bio under their name on the Impact card. */
  bio: string | null
}

// registration_count is a computed column, so it has to be asked for by name.
const EVENT_COLUMNS = "*, registration_count, pending_count"
// Open events read for the Discover row. Full ones are dropped afterwards, so read a few extra.
const DISCOVER_FETCH = 24

type Signup = {
  status: Enums<"registration_status">
  attendance_status: string | null
  hours: number | null
  event_id: string
}

/**
 * Plain server-side function - not a Server Action. Call it from a Server
 * Component, Server Action, or Route Handler; do not add "use server" here.
 *
 * Everything the volunteer home page shows, in four small reads. RLS decides what
 * comes back: a volunteer sees published events plus the ones they signed up
 * for, and only their own signups.
 */
export async function getVolunteerHome(now?: number): Promise<VolunteerHomeResult<VolunteerHome>> {
  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data: volunteer, error: volunteerError } = await supabase
    .from("volunteers")
    .select("id, status, avatar_path, bio")
    .eq("user_id", user.id)
    .maybeSingle()
  if (volunteerError) {
    return { ok: false, error: backendError("events/volunteerHome", volunteerError) }
  }

  let registrations: Signup[] = []
  if (volunteer) {
    const { data, error } = await supabase
      .from("registrations")
      .select("status, attendance_status, hours, event_id")
      .eq("volunteer_id", volunteer.id)
    if (error) {
      return { ok: false, error: backendError("events/volunteerHome", error) }
    }
    registrations = data ?? []
  }

  // Read the clock only after the request-bound reads above (Cache Components).
  const at = now ?? Date.now()
  // Every sign-up but a cancelled one: a cancelled spot can be taken up again, so that event is offered like any other.
  const mine = new Map(
    registrations.filter((registration) => registration.status !== "cancelled").map((r) => [r.event_id, r])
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
  const pending: string[] = []
  const rejected: string[] = []
  let hours = 0
  let eventsAttended = 0
  for (const event of mineResult.data ?? []) {
    const signup = mine.get(event.id)
    if (!signup) continue
    // The staff rule (docs/role-model.md): still signed up and marked attended, whatever the event's status.
    if (signup.status === "registered" && signup.attendance_status === "attended") {
      hours += creditedHours({ ...signup, starts_at: event.starts_at, ends_at: event.ends_at })
      eventsAttended += 1
    }
    if (event.status !== "published" || deriveEventState(event, at).phase === "ended") continue
    upcoming.push(event)
    if (signup.status === "pending") pending.push(event.id)
    if (signup.status === "rejected") rejected.push(event.id)
  }

  const discover = (openResult.data ?? [])
    .filter((event) => !mine.has(event.id) && deriveEventState(event, at).registration === "open")
    .slice(0, DISCOVER_FETCH)

  return {
    ok: true,
    data: {
      volunteerStatus: volunteer?.status ?? null,
      upcoming,
      pending,
      rejected,
      discover,
      hours,
      eventsAttended,
      avatarPath: volunteer?.avatar_path ?? null,
      bio: volunteer?.bio ?? null,
    },
  }
}
