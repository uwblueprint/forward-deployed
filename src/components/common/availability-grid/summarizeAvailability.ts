import type { Shift, VolunteerAvailabilitySlot } from "@/lib/adapters"
import { capitalize } from "@/lib/format"
import { SHIFTS, WEEKDAYS } from "@/lib/availability-slots"

const SHIFT_ABBREVIATION: Record<Shift, string> = { morning: "AM", afternoon: "PM", evening: "Eve" }

function order(slot: VolunteerAvailabilitySlot): number {
  return WEEKDAYS.indexOf(slot.weekday) * SHIFTS.length + SHIFTS.indexOf(slot.shift)
}

/** A compact "Mon AM, Wed AM, Fri PM" summary, in weekday then shift order - for table cells and other tight spaces. */
export function summarizeAvailability(slots: VolunteerAvailabilitySlot[]): string {
  return [...slots]
    .sort((a, b) => order(a) - order(b))
    .map((slot) => `${capitalize(slot.weekday.slice(0, 3))} ${SHIFT_ABBREVIATION[slot.shift]}`)
    .join(", ")
}
