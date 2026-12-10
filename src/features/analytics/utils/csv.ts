import { EVENT_TIME_ZONE } from "@/features/events"
import { toCsv, type CsvValue } from "@/lib/csv"

import type { CompletedEventRow } from "../api/report"

const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: EVENT_TIME_ZONE })

/** Hours to one decimal: "2", "2.5". */
export function formatHours(hours: number): string {
  return String(Math.round(hours * 10) / 10)
}

/** The completed-events table as a CSV file, one row per event. */
export function completedEventsCsv(events: CompletedEventRow[]): string {
  return toCsv([
    ["Event", "Date", "Location", "Status", "Registered", "Capacity", "Attended", "Volunteer hours"],
    ...events.map((event) => [
      event.title,
      dateFormat.format(new Date(event.starts_at)),
      event.location,
      "Completed",
      event.registered,
      event.capacity,
      event.attended,
      formatHours(event.volunteerHours),
    ]),
  ] satisfies CsvValue[][])
}
