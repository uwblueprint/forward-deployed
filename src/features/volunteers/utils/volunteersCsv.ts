import { summarizeAvailability } from "@/components/common/availability-grid"
import { VOLUNTEER_STATUS_LABEL } from "@/components/common/data-display"
import type { VolunteerWithUser } from "@/lib/adapters"
import { toCsv } from "@/lib/csv"
import { formatTableDate, fullName } from "@/lib/format"

/**
 * The directory's Export: one row per volunteer, with what the table shows and
 * searches. `lastActive` maps each volunteer to the start of the latest event
 * they attended (null for never); left out, the column is blank.
 */
export function volunteersCsv(
  volunteers: VolunteerWithUser[],
  lastActive?: Record<string, string | null>
): string {
  return toCsv([
    ["Name", "Email", "Phone", "Location", "Status", "Skills", "Availability", "Signed up", "Last active"],
    ...volunteers.map((v) => [
      fullName(v.user),
      v.user?.email ?? "",
      v.phone ?? "",
      v.location ?? "",
      VOLUNTEER_STATUS_LABEL[v.status],
      v.skills.join(", "),
      summarizeAvailability(v.availability),
      formatTableDate(v.created_at),
      lastActive ? (lastActive[v.id] ? formatTableDate(lastActive[v.id]) : "Never") : "",
    ]),
  ])
}
