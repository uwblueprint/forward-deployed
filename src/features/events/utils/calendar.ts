// Pure calendar helpers for the volunteer Events page (month grid, date presets).
// Days are "YYYY-MM-DD" and months "YYYY-MM", both on EVENT_TIME_ZONE's calendar,
// so server and client agree on what "today" and "this week" are.
import type { Event } from "@/lib/adapters/types"

import { EVENT_TIME_ZONE, dayRangeToBounds, isCalendarDay } from "./formatEvent"

const DAY_MS = 24 * 60 * 60 * 1000

const dayPartsFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: EVENT_TIME_ZONE,
})

/** The calendar day an instant falls on in EVENT_TIME_ZONE. */
export function zonedDay(instant: string | number | Date): string {
  const parts = dayPartsFormat.formatToParts(new Date(instant))
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}

/** The day an event starts on. A multi-day event sits on its first day. */
export function eventDay(event: Pick<Event, "starts_at">): string {
  return zonedDay(event.starts_at)
}

function utc(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

export function addDays(day: string, days: number): string {
  return new Date(utc(day).getTime() + days * DAY_MS).toISOString().slice(0, 10)
}

/** 0 for Sunday through 6 for Saturday. */
export function weekdayOf(day: string): number {
  return utc(day).getUTCDay()
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

/** True for a "YYYY-MM" month. */
export function isCalendarMonth(value: string): boolean {
  return MONTH.test(value)
}

export function monthOf(day: string): string {
  return day.slice(0, 7)
}

export function addMonths(month: string, months: number): string {
  const [year, index] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, index - 1 + months, 1))
  return date.toISOString().slice(0, 7)
}

/** The first and last day of a month. */
export function monthSpan(month: string): { from: string; to: string } {
  const from = `${month}-01`
  return { from, to: addDays(`${addMonths(month, 1)}-01`, -1) }
}

/** The ISO bounds getOpportunities takes for every event starting in `month`. */
export function monthBounds(month: string): { startsAfter?: string; startsBefore?: string } {
  const { from, to } = monthSpan(month)
  return dayRangeToBounds(from, to)
}

/** Whole weeks, Sunday to Saturday, covering the month (Figma calendar: Sun first). */
export function monthWeeks(month: string): string[][] {
  const { from, to } = monthSpan(month)
  let day = addDays(from, -weekdayOf(from))
  const last = addDays(to, 6 - weekdayOf(to))
  const weeks: string[][] = []
  while (day <= last) {
    const week: string[] = []
    for (let i = 0; i < 7; i++) {
      week.push(day)
      day = addDays(day, 1)
    }
    weeks.push(week)
  }
  return weeks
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
const longDayFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

/** "Nov 17" */
export function formatShortDay(day: string): string {
  return isCalendarDay(day) ? shortDayFormat.format(utc(day)) : day
}

/** "Saturday, November 14, 2026", for accessible names. */
export function formatLongDay(day: string): string {
  return longDayFormat.format(utc(day))
}

/** "November 2026" */
export function formatMonth(month: string): string {
  return monthFormat.format(utc(`${month}-01`))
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
  timeZone: EVENT_TIME_ZONE,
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
