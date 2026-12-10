import type { Enums } from "@/lib/supabase/database.types"

import { StatusChip, type StatusTone } from "./StatusChip"

type Status = Enums<"volunteer_status">

// Figma "Volunteer CRM" "Application status" set: a pending application is
// "New". The set's "In review" and "Withdrawn" have no stored status, so they
// never show. Drawn without icons in the confirmed frames.
const STATUS: Record<Status, { label: string; tone: StatusTone }> = {
  pending: { label: "New", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
}

export const APPLICATION_STATUS_LABEL: Record<Status, string> = {
  pending: STATUS.pending.label,
  approved: STATUS.approved.label,
  rejected: STATUS.rejected.label,
}

/** An application's status, in words; the tone only reinforces it. */
export function ApplicationStatusChip({ status, className }: { status: Status; className?: string }) {
  const { label, tone } = STATUS[status]
  return (
    <StatusChip tone={tone} className={className}>
      {label}
    </StatusChip>
  )
}
