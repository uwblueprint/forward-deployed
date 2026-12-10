"use client"

import { useRouter } from "next/navigation"
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"
import { useState, useTransition } from "react"

import { StatusChip } from "@/components/common/data-display"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { setAttendanceAction } from "../api/actions"
import type { AttendanceStatus } from "../api/eventRegistrations"
import { attendanceErrorMessage } from "./eventErrorMessages"

export const ATTENDANCE_OPTIONS = {
  attended: { label: "Attended", tone: "success", icon: CheckIcon },
  no_show: { label: "No Show", tone: "danger", icon: XIcon },
} as const

const CHOICES = Object.keys(ATTENDANCE_OPTIONS) as AttendanceStatus[]

function isAttendance(value: string | null): value is AttendanceStatus {
  return value === "attended" || value === "no_show"
}

/** Figma `Event-status-chip`: "Attended" (check), "No Show" (x), or grey "Select" while unset. */
export function AttendanceChip({ status }: { status: AttendanceStatus | null }) {
  if (!status) return <StatusChip tone="neutral">Select</StatusChip>
  const { label, tone, icon } = ATTENDANCE_OPTIONS[status]
  return (
    <StatusChip tone={tone} icon={icon}>
      {label}
    </StatusChip>
  )
}

export type AttendanceSelectProps = {
  registrationId: string
  /** Names the control: "Attendance for Morgan Chen". */
  volunteerName: string
  attendance: string | null
  /** Before the event starts nothing can be recorded; the chip still shows. */
  disabled?: boolean
  onError: (message: string | null) => void
}

/**
 * The attendance cell on the Attendance tab (Figma `1587:39646`): the chip is
 * the trigger of a menu of statuses. Recorded attendance can be corrected but
 * not cleared (the database refuses), so "Select" is never offered as a choice.
 */
export function AttendanceSelect({ registrationId, volunteerName, attendance, disabled, onError }: AttendanceSelectProps) {
  const router = useRouter()
  const [saving, startSaving] = useTransition()
  const current = isAttendance(attendance) ? attendance : null

  // Shows the choice at once; follows the server again once the refreshed row arrives.
  const [shown, setShown] = useState(current)
  const [synced, setSynced] = useState(current)
  if (current !== synced) {
    setSynced(current)
    setShown(current)
  }

  function record(next: AttendanceStatus) {
    if (next === shown) return
    onError(null)
    setShown(next)
    startSaving(async () => {
      const result = await setAttendanceAction(registrationId, next)
      if (!result.ok) {
        setShown(current)
        onError(attendanceErrorMessage(result.error))
      }
      // Also after a failure: the row may have changed under us.
      router.refresh()
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled || saving}
        aria-label={`Attendance for ${volunteerName}: ${shown ? ATTENDANCE_OPTIONS[shown].label : "not recorded"}`}
        className="-mx-1 inline-flex w-full max-w-44 items-center justify-between gap-2 rounded-sm px-1 py-1 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-60 data-popup-open:bg-selected"
      >
        <AttendanceChip status={shown} />
        <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto min-w-44">
        <DropdownMenuRadioGroup value={shown ?? ""} onValueChange={(value: string) => isAttendance(value) && record(value)}>
          {CHOICES.map((choice) => (
            <DropdownMenuRadioItem key={choice} value={choice} closeOnClick aria-label={ATTENDANCE_OPTIONS[choice].label}>
              <AttendanceChip status={choice} />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
