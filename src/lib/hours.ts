const HOUR_MS = 60 * 60 * 1000

interface CreditedHoursInput {
  /** registrations.hours: what staff credited, or null for the event's own length. */
  hours: number | null
  /** registrations.attendance_status: only "attended" earns hours. */
  attendance_status: string | null
  /** The event's times. */
  starts_at: string
  ends_at: string
}

/**
 * Volunteer hours one signup earns: its own `hours` when staff set them,
 * otherwise the event's length; nothing unless the volunteer attended.
 * Same rule as private.event_impact in the database, so app totals match it.
 */
export function creditedHours({ hours, attendance_status, starts_at, ends_at }: CreditedHoursInput): number {
  if (attendance_status !== "attended") return 0
  if (hours != null) return hours
  return Math.max(0, (Date.parse(ends_at) - Date.parse(starts_at)) / HOUR_MS)
}

/** Total hours as "242", "2.5": one decimal at most. One signup's hours show two places instead. */
export function formatImpactHours(hours: number): string {
  return String(Math.round(hours * 10) / 10)
}
