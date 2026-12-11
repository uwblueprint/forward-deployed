import { csvDate, toCsv, type CsvValue } from "@/lib/csv"
import { formatImpactHours } from "@/lib/hours"

import type { CompletedEventRow } from "../api/report"

/** The completed-events table as a CSV file, one row per event. */
export function completedEventsCsv(events: CompletedEventRow[]): string {
  return toCsv([
    ["Event", "Date", "Location", "Status", "Registered", "Capacity", "Attended", "Volunteer hours"],
    ...events.map((event) => [
      event.title,
      csvDate(event.starts_at),
      event.location,
      "Completed",
      event.registered,
      event.capacity,
      event.attended,
      formatImpactHours(event.volunteerHours),
    ]),
  ] satisfies CsvValue[][])
}
