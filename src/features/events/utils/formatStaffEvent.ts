// Display helpers for the staff event screens (Figma "Event Management"); safe in client components.
import type { Event } from "@/lib/adapters/types"
import { DISPLAY_TIME_ZONE } from "@/lib/format"
import { creditedHours } from "@/lib/hours"

const clockFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
  timeZone: DISPLAY_TIME_ZONE,
})

const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: DISPLAY_TIME_ZONE,
})

const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: DISPLAY_TIME_ZONE,
})

type Clock = { time: string; period: string; zone: string }

// From parts, so the output never carries the narrow no-break space newer ICU puts before "PM".
function clock(date: Date): Clock {
  const parts = clockFormat.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  return { time: `${get("hour")}:${get("minute")}`, period: get("dayPeriod"), zone: get("timeZoneName") }
}

/**
 * "6:00–8:00 PM EDT" (Figma event tiles): the period once when both ends share it,
 * "10:00 AM–12:00 PM EDT" when they don't, and both zones when a clock change falls between.
 */
export function formatCompactTimeRange(event: Pick<Event, "starts_at" | "ends_at">): string {
  const start = clock(new Date(event.starts_at))
  const end = clock(new Date(event.ends_at))
  if (start.zone !== end.zone) {
    return `${start.time} ${start.period} ${start.zone}–${end.time} ${end.period} ${end.zone}`
  }
  const from = start.period === end.period ? start.time : `${start.time} ${start.period}`
  return `${from}–${end.time} ${end.period} ${end.zone}`
}

/** "Tuesday, Nov 10, 2026" on the organization's clock. */
export function formatLongDate(iso: string): string {
  return dateFormat.format(new Date(iso))
}

/** "Saturday, Nov 21, 2026", or both days for an event that runs past midnight. */
export function formatEventDate(event: Pick<Event, "starts_at" | "ends_at">): string {
  const start = formatLongDate(event.starts_at)
  const end = formatLongDate(event.ends_at)
  return start === end ? start : `${start} to ${end}`
}

/** "Nov 20, 2026, 8:00 PM" on the organization's clock (without ICU's narrow space before "PM"). */
export function formatEventDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso)).replace(/\u202f/g, " ")
}

/** Hours to two places at most: "2", "1.5", "1.33". */
export function formatHours(hours: number): string {
  return String(Math.round(hours * 100) / 100)
}

/** The event's length: what an attended volunteer is credited with unless staff set their hours. */
export function eventLengthHours(event: Pick<Event, "starts_at" | "ends_at">): number {
  return creditedHours({ hours: null, attendance_status: "attended", starts_at: event.starts_at, ends_at: event.ends_at })
}
