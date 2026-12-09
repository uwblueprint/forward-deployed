import { EVENT_TIME_ZONE } from "@/features/events/utils/formatEvent"

import type { CompletedEventRow } from "../api/report"

// A spreadsheet runs a cell that starts with one of these as a formula. Event
// titles and locations are typed by people, so such a cell is made plain text.
const FORMULA_START = /^[=+\-@\t\r]/

function cell(value: string | number | null): string {
  if (value == null) return ""
  let text = String(value)
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: EVENT_TIME_ZONE })

/** Hours to one decimal: "2", "2.5". */
export function formatHours(hours: number): string {
  return String(Math.round(hours * 10) / 10)
}

export function eventHours(event: Pick<CompletedEventRow, "starts_at" | "ends_at">): number {
  return (Date.parse(event.ends_at) - Date.parse(event.starts_at)) / (60 * 60 * 1000)
}

/** The completed-events table as a CSV file, one row per event. */
export function completedEventsCsv(events: CompletedEventRow[]): string {
  const rows: (string | number | null)[][] = [
    ["Event", "Date", "Location", "Status", "Registered", "Capacity", "Attended", "Volunteer hours"],
    ...events.map((event) => [
      event.title,
      dateFormat.format(new Date(event.starts_at)),
      event.location,
      "Completed",
      event.registered,
      event.capacity,
      event.attended,
      formatHours(eventHours(event) * event.attended),
    ]),
  ]
  // The leading mark tells Excel the file is UTF-8; without it accented names come out garbled.
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
}
