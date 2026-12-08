"use client"

import type { Shift, VolunteerAvailabilitySlot, Weekday } from "@/lib/adapters"
import { cn } from "@/lib/utils"

const WEEKDAYS: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
const SHIFTS: Shift[] = ["morning", "afternoon", "evening"]

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function isSelected(value: VolunteerAvailabilitySlot[], weekday: Weekday, shift: Shift) {
  return value.some((slot) => slot.weekday === weekday && slot.shift === shift)
}

/** Only the grid's four outer corners are rounded 8px (radius/base); every other cell stays 4px (radius/xs), like one continuous rounded block. */
function cornerClass(dayIndex: number, shiftIndex: number): string {
  const first = dayIndex === 0
  const last = dayIndex === WEEKDAYS.length - 1
  const top = shiftIndex === 0
  const bottom = shiftIndex === SHIFTS.length - 1
  if (first && top) return "rounded-tl-xl"
  if (first && bottom) return "rounded-bl-xl"
  if (last && top) return "rounded-tr-xl"
  if (last && bottom) return "rounded-br-xl"
  return ""
}

export interface AvailabilityGridProps {
  value: VolunteerAvailabilitySlot[]
  /** Omit for a read-only display (e.g. a review or detail screen). */
  onChange?: (value: VolunteerAvailabilitySlot[]) => void
  /** Selected-cell color override (e.g. the onboarding Review step's gray summary, per Figma). Defaults to the primary blue used everywhere else. */
  selectedClassName?: string
  /** Shows the "Not available" / "Available" color key below the grid, per Figma - only on the editable Availability step, not read-only summaries. */
  legend?: boolean
  "aria-describedby"?: string
}

/**
 * A day x shift grid (FOR-105): each cell is an independent (weekday, shift)
 * selection, matching public.volunteer_availability - not a day-list plus
 * one shift for all of them.
 */
export function AvailabilityGrid({
  value,
  onChange,
  selectedClassName = "bg-primary",
  legend = false,
  ...rest
}: AvailabilityGridProps) {
  const readOnly = !onChange

  function toggle(weekday: Weekday, shift: Shift) {
    if (!onChange) return
    onChange(
      isSelected(value, weekday, shift)
        ? value.filter((slot) => !(slot.weekday === weekday && slot.shift === shift))
        : [...value, { weekday, shift }]
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <table className="w-full table-fixed border-separate border-spacing-0.5 text-sm" {...rest}>
      <caption className="sr-only">Weekly availability</caption>
      <thead>
        <tr>
          <th scope="col" className="w-16" />
          {WEEKDAYS.map((day) => (
            <th key={day} className="pb-1 text-center text-xs font-normal text-[#78716c] capitalize">
              {day.slice(0, 3)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SHIFTS.map((shift, shiftIndex) => (
          <tr key={shift}>
            <th scope="row" className="pr-3 text-left text-xs font-normal text-[#78716c] capitalize">
              {shift}
            </th>
            {WEEKDAYS.map((day, dayIndex) => {
              const selected = isSelected(value, day, shift)
              return (
                <td key={day} className="p-0">
                  <button
                    type="button"
                    role={readOnly ? undefined : "checkbox"}
                    aria-checked={readOnly ? undefined : selected}
                    aria-label={`${capitalize(day)} ${shift}`}
                    disabled={readOnly}
                    onClick={() => toggle(day, shift)}
                    className={cn(
                      "h-[47px] w-full transition-colors",
                      cornerClass(dayIndex, shiftIndex) || "rounded-md",
                      selected ? selectedClassName : "bg-[#f2f1f0]",
                      readOnly ? "cursor-default" : "cursor-pointer hover:opacity-80"
                    )}
                  />
                </td>
              )
            })}
          </tr>
        ))}
        </tbody>
      </table>
      {legend && (
        <div className="flex w-full items-center justify-center gap-4">
          <div className="flex items-center gap-2">
            <div className="size-6 rounded-md bg-[#e7e5e4]" />
            <span className="text-xs text-[#78716c]">Not available</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="size-6 rounded-md bg-primary" />
            <span className="text-xs text-[#78716c]">Available</span>
          </div>
        </div>
      )}
    </div>
  )
}
