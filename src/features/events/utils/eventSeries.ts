// Recurring events: every date in a series, worked out from the first event.
// Pure, so the create form previews exactly what the server will insert.
import type { EventRepeat, EventRepeatFrequency } from "../schemas/eventSchema"
import { MAX_SERIES_EVENTS } from "../schemas/eventSchema"
import { fromZonedInput, toZonedInput } from "./formatEvent"

export type SeriesDates = {
  starts_at: string
  ends_at: string
  registration_deadline: string | null
}

const DAY_MS = 24 * 60 * 60 * 1000

function dayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) / DAY_MS
}

function dayFromNumber(days: number): string {
  return new Date(days * DAY_MS).toISOString().slice(0, 10)
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}

const STEP_DAYS: Record<Exclude<EventRepeatFrequency, "monthly">, number> = { daily: 1, weekly: 7, biweekly: 14 }

/**
 * The nth start day after `first` (n = 0 is `first`). Monthly keeps the day of
 * the month, or the month's last day when it is shorter (the 31st becomes
 * Feb 28), always counted from the first event so it never drifts.
 */
function nthDay(first: string, frequency: EventRepeatFrequency, n: number): string {
  if (frequency !== "monthly") return dayFromNumber(dayNumber(first) + n * STEP_DAYS[frequency])
  const [year, month, day] = first.split("-").map(Number)
  const monthIndex = month - 1 + n
  const targetYear = year + Math.floor(monthIndex / 12)
  const targetMonth = ((monthIndex % 12) + 12) % 12
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth))
  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`
}

/** An instant moved by whole days on the organization's clock, so 6 PM stays 6 PM across a clock change. */
function shiftDays(iso: string, days: number): string {
  const [day, time] = toZonedInput(iso).split("T")
  return fromZonedInput(`${dayFromNumber(dayNumber(day) + days)}T${time}`) ?? iso
}

/**
 * Every event in the series, the first included, in order. Each keeps the
 * first event's clock times; its end and registration deadline move by the
 * same number of days as its start. Stops one past the database's limit, so
 * a caller can tell the series is too long.
 */
export function seriesOccurrences(first: SeriesDates, repeat: EventRepeat): SeriesDates[] {
  const firstDay = toZonedInput(first.starts_at).slice(0, 10)
  const wanted = repeat.count ?? MAX_SERIES_EVENTS + 1
  const occurrences: SeriesDates[] = []
  for (let n = 0; occurrences.length < Math.min(wanted, MAX_SERIES_EVENTS + 1); n++) {
    const day = nthDay(firstDay, repeat.frequency, n)
    if (repeat.untilDate && day > repeat.untilDate) break
    const offset = dayNumber(day) - dayNumber(firstDay)
    occurrences.push({
      starts_at: offset === 0 ? first.starts_at : shiftDays(first.starts_at, offset),
      ends_at: offset === 0 ? first.ends_at : shiftDays(first.ends_at, offset),
      registration_deadline:
        first.registration_deadline && offset !== 0
          ? shiftDays(first.registration_deadline, offset)
          : first.registration_deadline,
    })
  }
  return occurrences
}

/** Why this repeat can't be saved for an event starting at `startsAt`, or null. */
export function repeatProblem(first: SeriesDates, repeat: EventRepeat): string | null {
  const firstDay = toZonedInput(first.starts_at).slice(0, 10)
  if (repeat.untilDate !== undefined && repeat.untilDate <= firstDay) {
    return "Choose an end date after the event's first date"
  }
  if (seriesOccurrences(first, repeat).length > MAX_SERIES_EVENTS) {
    return `A series can have at most ${MAX_SERIES_EVENTS} events. Choose an earlier end date.`
  }
  return null
}

export const REPEAT_LABELS: Record<EventRepeatFrequency | "none", string> = {
  none: "Does not repeat",
  daily: "Daily",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
}
