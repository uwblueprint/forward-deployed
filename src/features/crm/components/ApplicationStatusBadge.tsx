import { APPLICATION_STATUS_LABEL, ApplicationStatusChip } from "@/components/common/data-display"
import type { Enums } from "@/lib/supabase/database.types"

export { APPLICATION_STATUS_LABEL }

/** An application's status ("New", "Approved", "Rejected"). The volunteer profile uses the same chip. */
export function ApplicationStatusBadge({ status }: { status: Enums<"volunteer_status"> }) {
  return <ApplicationStatusChip status={status} />
}
