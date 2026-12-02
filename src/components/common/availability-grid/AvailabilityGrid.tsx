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

export interface AvailabilityGridProps {
  value: VolunteerAvailabilitySlot[]
  /** Omit for a read-only display (e.g. a review or detail screen). */
  onChange?: (value: VolunteerAvailabilitySlot[]) => void
  "aria-describedby"?: string
}

/**
 * A day x shift grid (FOR-105): each cell is an independent (weekday, shift)
 * selection, matching public.volunteer_availability - not a day-list plus
 * one shift for all of them.
 */
export function AvailabilityGrid({ value, onChange, ...rest }: AvailabilityGridProps) {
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
    <table className="w-full border-collapse text-sm" {...rest}>
      <caption className="sr-only">Weekly availability</caption>
      <thead>
        <tr>
          <th scope="col" className="w-20" />
          {WEEKDAYS.map((day) => (
            <th key={day} scope="col" className="p-1 text-center font-medium capitalize">
              {day.slice(0, 3)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SHIFTS.map((shift) => (
          <tr key={shift}>
            <th scope="row" className="p-1 text-left font-medium capitalize">
              {shift}
            </th>
            {WEEKDAYS.map((day) => {
              const selected = isSelected(value, day, shift)
              return (
                <td key={day} className="p-1 text-center">
                  <button
                    type="button"
                    role={readOnly ? undefined : "checkbox"}
                    aria-checked={readOnly ? undefined : selected}
                    aria-label={`${capitalize(day)} ${shift}`}
                    disabled={readOnly}
                    onClick={() => toggle(day, shift)}
                    className={cn(
                      "size-8 rounded-md border transition-colors",
                      selected ? "border-primary bg-primary" : "border-border bg-muted",
                      readOnly ? "cursor-default" : "cursor-pointer hover:border-primary"
                    )}
                  />
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
