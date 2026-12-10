import { toCsv } from "@/lib/csv"
import { fullName } from "@/lib/format"

import type { EventRegistration } from "../api/eventRegistrations"
import { EVENT_TIME_ZONE } from "./formatEvent"

const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: EVENT_TIME_ZONE })

/** What the roster and its export call a sign-up's state. */
export function registrationStatusLabel(registration: Pick<EventRegistration, "status" | "attendance_status">): string {
  if (registration.status === "cancelled") return "Cancelled"
  if (registration.status === "pending") return "Pending review"
  if (registration.status === "rejected") return "Rejected"
  if (registration.attendance_status === "attended") return "Attended"
  if (registration.attendance_status === "no_show") return "No Show"
  return "Registered"
}

/** An event's roster as a CSV file, one row per sign-up. */
export function rosterCsv(registrations: EventRegistration[]): string {
  return toCsv([
    ["Name", "Email", "Signed up", "Status"],
    ...registrations.map((registration) => [
      fullName(registration.volunteer?.user) || null,
      registration.volunteer?.user?.email ?? null,
      dateFormat.format(new Date(registration.created_at)),
      registrationStatusLabel(registration),
    ]),
  ])
}

/** "Community Food Pantry Sort" -> "community-food-pantry-sort-roster.csv" */
export function rosterFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return `${slug || "event"}-roster.csv`
}
