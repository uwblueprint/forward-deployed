import type { Enums } from "@/lib/supabase/database.types"

import { StatusChip, type StatusTone } from "./StatusChip"

type Status = Enums<"volunteer_status">

const TONE: Record<Status, StatusTone> = { pending: "info", approved: "success", rejected: "danger" }

// Figma "Volunteer CRM" volunteer chips read "Active" for an approved volunteer.
// Pending and rejected people have no volunteer chip in Figma, so they keep their own words.
export const VOLUNTEER_STATUS_LABEL: Record<Status, string> = {
  pending: "Pending",
  approved: "Active",
  rejected: "Rejected",
}

// Figma "Application status" set: a pending application is "New". The set's "In
// review" and "Withdrawn" have no stored status, so they never show.
export const APPLICATION_STATUS_LABEL: Record<Status, string> = {
  pending: "New",
  approved: "Approved",
  rejected: "Rejected",
}

type ChipProps = { status: Status; className?: string }

// Both are drawn without icons in the confirmed frames; the words carry the status.
export function VolunteerStatusChip({ status, className }: ChipProps) {
  return (
    <StatusChip tone={TONE[status]} className={className}>
      {VOLUNTEER_STATUS_LABEL[status]}
    </StatusChip>
  )
}

export function ApplicationStatusChip({ status, className }: ChipProps) {
  return (
    <StatusChip tone={TONE[status]} className={className}>
      {APPLICATION_STATUS_LABEL[status]}
    </StatusChip>
  )
}
