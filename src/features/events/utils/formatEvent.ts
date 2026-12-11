// Pure display helpers for the volunteer event screens; safe in client components.
import type { Event } from "@/lib/adapters/types"
import { addDays, isCalendarDay } from "@/lib/calendar"
import { DISPLAY_TIME_ZONE } from "@/lib/format"

const dayFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  timeZone: DISPLAY_TIME_ZONE,
})

/** "Saturday, Oct 31" */
export function formatEventDay(event: Pick<Event, "starts_at">): string {
  return dayFormat.format(new Date(event.starts_at))
}

/** Spots still open, or null when the event has no capacity limit. Never negative. */
export function spotsLeft(event: Pick<Event, "capacity" | "registration_count">): number | null {
  if (event.capacity == null) return null
  return Math.max(0, event.capacity - (event.registration_count ?? 0))
}

// events/schemas/eventSchema.ts imports it from here.
export { isCalendarDay }

const offsetFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: DISPLAY_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

// How far DISPLAY_TIME_ZONE's wall clock is ahead of UTC at `instant`.
function zoneOffsetMs(instant: number): number {
  const parts = offsetFormat.formatToParts(new Date(instant))
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value)
  const wallClock = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"))
  return wallClock - instant
}

/** The instant a YYYY-MM-DD day starts in DISPLAY_TIME_ZONE. */
function startOfDay(day: string): number {
  const utcMidnight = Date.parse(`${day}T00:00:00Z`)
  return utcMidnight - zoneOffsetMs(utcMidnight)
}

/**
 * A "from"/"to" calendar-day pair (both inclusive, in DISPLAY_TIME_ZONE) as the
 * ISO bounds getOpportunities takes. Invalid days are ignored.
 */
export function dayRangeToBounds(from?: string, to?: string): { startsAfter?: string; startsBefore?: string } {
  const bounds: { startsAfter?: string; startsBefore?: string } = {}
  if (from && isCalendarDay(from)) bounds.startsAfter = new Date(startOfDay(from)).toISOString()
  if (to && isCalendarDay(to)) {
    bounds.startsBefore = new Date(startOfDay(addDays(to, 1)) - 1).toISOString()
  }
  return bounds
}

const ZONED_INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

/** An instant as the "YYYY-MM-DDTHH:mm" a datetime-local input takes, on DISPLAY_TIME_ZONE's clock. */
export function toZonedInput(iso: string): string {
  const instant = Date.parse(iso)
  if (Number.isNaN(instant)) return ""
  return new Date(instant + zoneOffsetMs(instant)).toISOString().slice(0, 16)
}

/**
 * The reverse: a datetime-local value read on DISPLAY_TIME_ZONE's clock, as an
 * ISO instant. Null for anything that isn't a real date and time.
 */
export function fromZonedInput(value: string): string | null {
  if (!ZONED_INPUT.test(value)) return null
  const wallClock = Date.parse(`${value}:00Z`)
  if (Number.isNaN(wallClock)) return null
  // The offset depends on the instant, which isn't known yet: guess with the
  // wall clock, then correct once, so times near a clock change land right.
  const guess = wallClock - zoneOffsetMs(wallClock)
  return new Date(wallClock - zoneOffsetMs(guess)).toISOString()
}
