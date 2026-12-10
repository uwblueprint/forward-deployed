// Which events the volunteer Events page lists, and in what order. Pure, so it
// can be tested and shared by the server page and client components.
import type { Event } from "@/lib/adapters/types"
import { publicFileUrl } from "@/lib/storage"

import { deriveEventState } from "./eventState"

const DAY_MS = 24 * 60 * 60 * 1000

/** How far back Discover shows events that are over, when no date range is chosen. */
export const RECENT_PAST_DAYS = 30

/** True once an event is over for a volunteer: completed by staff, or published and already ended. */
export function isEventOver(event: Event, now: number): boolean {
  if (event.status === "completed") return true
  return event.status === "published" && deriveEventState(event, now).phase === "ended"
}

/**
 * The Discover grid (Figma "Find Events"): published events that haven't
 * started, soonest first, then events that are over, most recent first and
 * greyed by the card. Started events are left out (nobody can join them), as
 * are cancelled ones. Without a date range only the last RECENT_PAST_DAYS of
 * past events show; with one, the range decides.
 */
export function discoverEvents(events: Event[], now: number, { dated = false }: { dated?: boolean } = {}): Event[] {
  const byStart = (a: Event, b: Event) => a.starts_at.localeCompare(b.starts_at)
  const upcoming = events
    .filter((event) => event.status === "published" && deriveEventState(event, now).phase === "upcoming")
    .sort(byStart)
  const cutoff = now - RECENT_PAST_DAYS * DAY_MS
  const past = events
    .filter((event) => isEventOver(event, now) && (dated || Date.parse(event.ends_at) >= cutoff))
    .sort((a, b) => byStart(b, a))
  return [...upcoming, ...past]
}

/**
 * The calendar's events: everything listed for the month except cancelled
 * events and ones already under way that the volunteer has no spot at.
 */
export function calendarEvents(events: Event[], now: number, registeredEventIds: readonly string[]): Event[] {
  return events.filter((event) => {
    if (event.status === "cancelled" || event.status === "draft") return false
    if (event.status === "published" && deriveEventState(event, now).phase === "in-progress") {
      return registeredEventIds.includes(event.id)
    }
    return true
  })
}

/** The event's cover image (public bucket event-covers), or null for the placeholder tile. */
export function eventCoverUrl(event: Pick<Event, "cover_image_path">): string | null {
  return publicFileUrl("event-covers", event.cover_image_path)
}

/**
 * True when signing up is still possible for a volunteer: registration is
 * open, or the event is full but keeps a waitlist (the sign-up then waits for
 * staff; the database decides, see route_registration).
 */
export function canSignUp(event: Event, now: number): boolean {
  const { registration } = deriveEventState(event, now)
  return registration === "open" || (registration === "full" && event.waitlist_enabled)
}
