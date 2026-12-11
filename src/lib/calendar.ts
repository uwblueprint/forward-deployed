// Days are "YYYY-MM-DD" and months "YYYY-MM": wall-calendar values with no zone. The
// maths and formats run in UTC so a day never shifts with the browser's offset.

const DAY = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

/** The day as a Date at its UTC midnight, for formatting with timeZone "UTC". */
export const utcMidnight = (day: string) => new Date(`${day}T00:00:00Z`)

/** True for a real YYYY-MM-DD date, like a date input sends. */
export function isCalendarDay(value: string): boolean {
  if (!DAY.test(value)) return false
  const date = utcMidnight(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

export function addDays(day: string, days: number): string {
  return new Date(utcMidnight(day).getTime() + days * DAY_MS).toISOString().slice(0, 10)
}

/** 0 for Sunday through 6 for Saturday. */
export function weekdayOf(day: string): number {
  return utcMidnight(day).getUTCDay()
}

export function monthOf(day: string): string {
  return day.slice(0, 7)
}

export function addMonths(month: string, months: number): string {
  const [year, index] = month.split("-").map(Number)
  return new Date(Date.UTC(year, index - 1 + months, 1)).toISOString().slice(0, 7)
}

/** The first and last day of a month. */
export function monthSpan(month: string): { from: string; to: string } {
  return { from: `${month}-01`, to: addDays(`${addMonths(month, 1)}-01`, -1) }
}

/** The same date in another month, or that month's last day when it is shorter. */
function shiftMonth(day: string, months: number): string {
  const target = addMonths(monthOf(day), months)
  const candidate = `${target}-${day.slice(8)}`
  const last = monthSpan(target).to
  return candidate > last ? last : candidate
}

/** Whole weeks, Sunday to Saturday, covering the month (Figma Calendar: Sunday first). */
export function monthWeeks(month: string): string[][] {
  const { from, to } = monthSpan(month)
  let day = addDays(from, -weekdayOf(from))
  const weeks: string[][] = []
  while (day <= to) {
    const week: string[] = []
    for (let i = 0; i < 7; i++) {
      week.push(day)
      day = addDays(day, 1)
    }
    weeks.push(week)
  }
  return weeks
}

/** A month grid's column headings, Sunday first: the short label and the day's name. */
export const WEEKDAYS = [
  ["Su", "Sunday"],
  ["Mo", "Monday"],
  ["Tu", "Tuesday"],
  ["We", "Wednesday"],
  ["Th", "Thursday"],
  ["Fr", "Friday"],
  ["Sa", "Saturday"],
] as const

/**
 * Where each key moves the focused day in a month grid (WAI-ARIA date picker):
 * arrows by day and week, Home/End to the week's ends, PageUp/PageDown by
 * month, or by year with `shift`.
 */
export const CALENDAR_KEY_STEPS: Record<string, (day: string, shift: boolean) => string> = {
  ArrowLeft: (day) => addDays(day, -1),
  ArrowRight: (day) => addDays(day, 1),
  ArrowUp: (day) => addDays(day, -7),
  ArrowDown: (day) => addDays(day, 7),
  Home: (day) => addDays(day, -weekdayOf(day)),
  End: (day) => addDays(day, 6 - weekdayOf(day)),
  PageUp: (day, shift) => shiftMonth(day, shift ? -12 : -1),
  PageDown: (day, shift) => shiftMonth(day, shift ? 12 : 1),
}

const longDayFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

/** "Saturday, November 14, 2026", for accessible names. */
export function formatLongDay(day: string): string {
  return longDayFormat.format(utcMidnight(day))
}

/** "November 2026" */
export function formatMonth(month: string): string {
  return monthFormat.format(utcMidnight(`${month}-01`))
}
