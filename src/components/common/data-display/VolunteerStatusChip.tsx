import { CircleCheckIcon, CircleXIcon, InboxIcon } from "lucide-react"

import type { Enums } from "@/lib/supabase/database.types"

import { StatusChip, type StatusChipProps } from "./StatusChip"

type Status = Enums<"volunteer_status">

const STATUS: Record<Status, Pick<StatusChipProps, "tone" | "icon"> & { label: string }> = {
  pending: { label: "Pending", tone: "info", icon: InboxIcon },
  approved: { label: "Approved", tone: "success", icon: CircleCheckIcon },
  rejected: { label: "Rejected", tone: "danger", icon: CircleXIcon },
}

export const VOLUNTEER_STATUS_LABEL: Record<Status, string> = {
  pending: STATUS.pending.label,
  approved: STATUS.approved.label,
  rejected: STATUS.rejected.label,
}

/** A volunteer's or an application's status; both use the same three values. */
export function VolunteerStatusChip({ status, className }: { status: Status; className?: string }) {
  const { label, tone, icon } = STATUS[status]
  return (
    <StatusChip tone={tone} icon={icon} className={className}>
      {label}
    </StatusChip>
  )
}
