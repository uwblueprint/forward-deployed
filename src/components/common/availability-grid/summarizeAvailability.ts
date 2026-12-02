import type { Shift, VolunteerAvailabilitySlot, Weekday } from "@/lib/adapters"

const WEEKDAY_ORDER: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
const SHIFT_ORDER: Shift[] = ["morning", "afternoon", "evening"]
const SHIFT_ABBREVIATION: Record<Shift, string> = { morning: "AM", afternoon: "PM", evening: "Eve" }

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function order(slot: VolunteerAvailabilitySlot): number {
  return WEEKDAY_ORDER.indexOf(slot.weekday) * SHIFT_ORDER.length + SHIFT_ORDER.indexOf(slot.shift)
}

/** A compact "Mon AM, Wed AM, Fri PM" summary, in weekday then shift order - for table cells and other tight spaces. */
export function summarizeAvailability(slots: VolunteerAvailabilitySlot[]): string {
  return [...slots]
    .sort((a, b) => order(a) - order(b))
    .map((slot) => `${capitalize(slot.weekday.slice(0, 3))} ${SHIFT_ABBREVIATION[slot.shift]}`)
    .join(", ")
}
