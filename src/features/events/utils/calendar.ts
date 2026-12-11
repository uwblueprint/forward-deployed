// Pure calendar helpers for the volunteer Events page (month grid, date presets).
// Days are "YYYY-MM-DD" and months "YYYY-MM", both on DISPLAY_TIME_ZONE's calendar,
// so server and client agree on what "today" and "this week" are.
import type { Event } from "@/lib/adapters/types"
import { addDays, isCalendarDay, monthOf, monthSpan, utcMidnight, weekdayOf } from "@/lib/calendar"
import { DISPLAY_TIME_ZONE } from "@/lib/format"

import { dayRangeToBounds } from "./formatEvent"

const dayPartsFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: DISPLAY_TIME_ZONE,
})

/** The calendar day an instant falls on in DISPLAY_TIME_ZONE. */
export function zonedDay(instant: string | number | Date): string {
  const parts = dayPartsFormat.formatToParts(new Date(instant))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}

/** The day an event starts on. A multi-day event sits on its first day. */
function eventDay(event: Pick<Event, "starts_at">): string {
  return zonedDay(event.starts_at)
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** True for a "YYYY-MM" month. */
export function isCalendarMonth(value: string): boolean {
  return MONTH.test(value)
}

/** The ISO bounds getOpportunities takes for every event starting in `month`. */
export function monthBounds(month: string): { startsAfter?: string; startsBefore?: string } {
  const { from, to } = monthSpan(month)
  return dayRangeToBounds(from, to)
}

/** The week around `today`, Monday to Sunday (Figma "This week": Nov 16 - Nov 22). */
export function weekAround(today: string): { from: string; to: string } {
  const sinceMonday = (weekdayOf(today) + 6) % 7
  const from = addDays(today, -sinceMonday)
  return { from, to: addDays(from, 6) }
}

/** The month around `today`, first to last day. */
export function monthAround(today: string): { from: string; to: string } {
  return monthSpan(monthOf(today))
}

const shortDayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })

/** "Nov 17" */
export function formatShortDay(day: string): string {
  return isCalendarDay(day) ? shortDayFormat.format(utcMidnight(day)) : day
}

/** "Nov 17 → Nov 22" (Figma date filter), or one end when the other is open. */
export function formatDayRange(from: string, to: string): string {
  if (from && to) return from === to ? formatShortDay(from) : `${formatShortDay(from)} → ${formatShortDay(to)}`
  if (from) return `From ${formatShortDay(from)}`
  if (to) return `Until ${formatShortDay(to)}`
  return ""
}

const tileTimeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: DISPLAY_TIME_ZONE,
})

/** A calendar tile's start time: "9 AM", "6:30 PM". */
export function formatTileTime(event: Pick<Event, "starts_at">): string {
  const parts = tileTimeFormat.formatToParts(new Date(event.starts_at))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  const minute = get("minute")
  return `${get("hour")}${minute === "00" ? "" : `:${minute}`} ${get("dayPeriod")}`
}

/** Events grouped by the day they start on, each day in start order. */
export function eventsByDay<T extends Pick<Event, "starts_at">>(events: T[]): Map<string, T[]> {
  const days = new Map<string, T[]>()
  for (const event of [...events].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const day = eventDay(event)
    days.set(day, [...(days.get(day) ?? []), event])
  }
  return days
}
