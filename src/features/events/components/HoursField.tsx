"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { Input } from "@/components/ui/input"

import { setAttendanceHoursAction } from "../api/actions"
import { MAX_CREDITED_HOURS, parseHoursInput } from "../utils/attendanceHours"
import { formatHours } from "../utils/formatStaffEvent"
import { attendanceErrorMessage } from "./eventErrorMessages"

export type HoursFieldProps = {
  registrationId: string
  /** Names the field: "Hours for Morgan Chen". */
  volunteerName: string
  /** What staff set, or null for the event's length. */
  hours: number | null
  /** The event's length, shown while the field is blank. */
  eventHours: number
  /** The hint under the table, so the default is explained once for every row. */
  describedBy?: string
  disabled?: boolean
  onError: (message: string | null) => void
}

const toText = (hours: number | null) => (hours == null ? "" : formatHours(hours))

/**
 * The Hours cell on the Attendance tab (Figma `1587:39646`, "devs - all the
 * hours are configurable"): 0 to 24 in quarter hours, blank for the event's
 * length. Saves when staff leave the field or press Enter; Escape puts back
 * what was saved. A blank field shows the event's length as its placeholder,
 * which is what creditedHours counts for it.
 */
export function HoursField({
  registrationId,
  volunteerName,
  hours,
  eventHours,
  describedBy,
  disabled,
  onError,
}: HoursFieldProps) {
  const router = useRouter()
  const [saving, startSaving] = useTransition()
  const [text, setText] = useState(toText(hours))
  const [invalid, setInvalid] = useState(false)

  // Follows the server once the refreshed row arrives.
  const [synced, setSynced] = useState(hours)
  if (hours !== synced) {
    setSynced(hours)
    setText(toText(hours))
    setInvalid(false)
  }

  function save() {
    const parsed = parseHoursInput(text)
    if (!parsed.ok) {
      setInvalid(true)
      onError(`${volunteerName}: ${parsed.message}`)
      return
    }
    setInvalid(false)
    if (parsed.hours === hours) {
      setText(toText(hours))
      return
    }
    onError(null)
    startSaving(async () => {
      const result = await setAttendanceHoursAction(registrationId, parsed.hours)
      if (!result.ok) {
        setText(toText(hours))
        onError(attendanceErrorMessage(result.error))
      }
      router.refresh()
    })
  }

  return (
    <Input
      type="number"
      inputMode="decimal"
      min={0}
      max={MAX_CREDITED_HOURS}
      step={0.25}
      size="sm"
      className="w-24 tabular-nums"
      aria-label={`Hours for ${volunteerName}`}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      placeholder={formatHours(eventHours)}
      value={text}
      disabled={disabled || saving}
      onChange={(event) => {
        setText(event.target.value)
        if (invalid) setInvalid(false)
      }}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault()
          // Saves through onBlur, so leaving the field afterwards doesn't save twice.
          event.currentTarget.blur()
        } else if (event.key === "Escape") {
          setText(toText(hours))
          setInvalid(false)
        }
      }}
    />
  )
}
