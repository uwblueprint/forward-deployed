import type { Event } from "@/lib/adapters/types"
import { toCsv } from "@/lib/csv"
import { fullName } from "@/lib/format"
import { creditedHours } from "@/lib/hours"

import type { EventRegistration } from "../api/eventRegistrations"
import { EVENT_TIME_ZONE } from "./formatEvent"
import { formatHours } from "./formatStaffEvent"

const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: EVENT_TIME_ZONE })

export type RegistrationStatusLabel =
  | "Registered"
  | "Attended"
  | "No Show"
  | "Cancelled"
  | "Pending review"
  | "Waitlist"
  | "Rejected"

/**
 * What the roster and its export call a sign-up's state. A sign-up waiting for
 * staff is "Waitlist" when the event doesn't require approval (so it can only
 * be waiting for a spot), else "Pending review".
 */
export function registrationStatusLabel(
  registration: Pick<EventRegistration, "status" | "attendance_status">,
  { requiresApproval = true }: { requiresApproval?: boolean } = {}
): RegistrationStatusLabel {
  if (registration.status === "cancelled") return "Cancelled"
  if (registration.status === "pending") return requiresApproval ? "Pending review" : "Waitlist"
  if (registration.status === "rejected") return "Rejected"
  if (registration.attendance_status === "attended") return "Attended"
  if (registration.attendance_status === "no_show") return "No Show"
  return "Registered"
}

export type RosterCsvContext = {
  event: Pick<Event, "starts_at" | "ends_at" | "requires_approval">
  /** The event's roles, to name each sign-up's role. */
  roles?: { id: string; name: string }[]
}

/**
 * An event's roster as a CSV file, one row per sign-up. Hours are what each
 * attended volunteer is credited with (creditedHours); blank for anyone else.
 */
export function rosterCsv(registrations: EventRegistration[], { event, roles = [] }: RosterCsvContext): string {
  const roleNames = new Map(roles.map((role) => [role.id, role.name]))
  return toCsv([
    ["Name", "Email", "Signed up", "Status", "Role", "Hours"],
    ...registrations.map((registration) => [
      fullName(registration.volunteer?.user) || null,
      registration.volunteer?.user?.email ?? null,
      dateFormat.format(new Date(registration.created_at)),
      registrationStatusLabel(registration, { requiresApproval: event.requires_approval }),
      (registration.role_id && roleNames.get(registration.role_id)) || null,
      registration.attendance_status === "attended"
        ? formatHours(
            creditedHours({
              hours: registration.hours,
              attendance_status: registration.attendance_status,
              starts_at: event.starts_at,
              ends_at: event.ends_at,
            })
          )
        : null,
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
