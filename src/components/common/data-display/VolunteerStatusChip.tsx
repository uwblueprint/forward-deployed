import type { Enums } from "@/lib/supabase/database.types"

import { StatusChip, type StatusChipProps } from "./StatusChip"

type Status = Enums<"volunteer_status">

// Figma "Volunteer CRM" volunteer chips read "Active" for an approved volunteer and
// carry no icon. Pending and rejected people have no volunteer chip in Figma, so
// they keep their own words. Applications have their own chip (crm's
// ApplicationStatusBadge: "New", "Approved", "Rejected").
const STATUS: Record<Status, Pick<StatusChipProps, "tone"> & { label: string }> = {
  pending: { label: "Pending", tone: "info" },
  approved: { label: "Active", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
}

export const VOLUNTEER_STATUS_LABEL: Record<Status, string> = {
  pending: STATUS.pending.label,
  approved: STATUS.approved.label,
  rejected: STATUS.rejected.label,
}

/** A volunteer's status, in words; the tone only reinforces it. */
export function VolunteerStatusChip({ status, className }: { status: Status; className?: string }) {
  const { label, tone } = STATUS[status]
  return (
    <StatusChip tone={tone} className={className}>
      {label}
    </StatusChip>
  )
}
