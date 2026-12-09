// Pure helpers for the staff Events page; safe in client components.
import type { Event } from "@/lib/adapters/types"

import { EVENT_TIME_ZONE } from "./formatEvent"

const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: EVENT_TIME_ZONE })
const yearFormat = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: EVENT_TIME_ZONE })

/** True once an event is over: its end has passed, or it was completed or cancelled. */
export function isPastEvent(event: Pick<Event, "status" | "ends_at">, now: number): boolean {
  if (event.status === "completed" || event.status === "cancelled") return true
  return new Date(event.ends_at).getTime() <= now
}

/** Upcoming events soonest first; past events most recent first. */
export function splitEventsByTime<T extends Pick<Event, "status" | "starts_at" | "ends_at">>(
  events: T[],
  now: number
): { upcoming: T[]; past: T[] } {
  const byStart = (a: T, b: T) => a.starts_at.localeCompare(b.starts_at)
  const upcoming = events.filter((event) => !isPastEvent(event, now)).sort(byStart)
  const past = events.filter((event) => isPastEvent(event, now)).sort((a, b) => byStart(b, a))
  return { upcoming, past }
}

export type EventMonth<T> = { key: string; label: string; events: T[] }

/**
 * Consecutive events in the same month, in the order given. The heading is the
 * month name, with the year added when it isn't the current one.
 */
export function groupEventsByMonth<T extends Pick<Event, "starts_at">>(events: T[], now: number): EventMonth<T>[] {
  const thisYear = yearFormat.format(new Date(now))
  const months: EventMonth<T>[] = []
  for (const event of events) {
    const start = new Date(event.starts_at)
    const year = yearFormat.format(start)
    const month = monthFormat.format(start)
    const key = `${year}-${month}`
    const last = months.at(-1)
    if (last?.key === key) last.events.push(event)
    else months.push({ key, label: year === thisYear ? month : `${month} ${year}`, events: [event] })
  }
  return months
}

/** Case-insensitive match on the title, location and category. */
export function matchesEventSearch(event: Pick<Event, "title" | "location" | "category">, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return [event.title, event.location, event.category].some((value) => value?.toLowerCase().includes(needle))
}
