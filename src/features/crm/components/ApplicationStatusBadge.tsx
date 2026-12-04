import { VolunteerStatusChip } from "@/components/common/data-display"
import type { Enums } from "@/lib/supabase/database.types"

/** An application's status. Same chip as the volunteer's own status, so the two always match. */
export function ApplicationStatusBadge({ status }: { status: Enums<"volunteer_status"> }) {
  return <VolunteerStatusChip status={status} />
}
