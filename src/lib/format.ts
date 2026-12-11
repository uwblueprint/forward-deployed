/**
 * Display formatting shared by the staff screens. A fixed locale and time zone
 * so the server and the browser render the same text. The organization is in
 * Waterloo; change the zone if a deployment serves somewhere else.
 */
export const DISPLAY_TIME_ZONE = "America/Toronto"

const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: DISPLAY_TIME_ZONE })

/** "Oct 9, 2026", or a dash for a missing date. */
export function formatDate(iso: string | null | undefined): string {
  return iso ? dateFormat.format(new Date(iso)) : "—"
}

/** First and last name joined; an empty string when neither is set. */
export function fullName(
  person: { first_name: string | null; last_name: string | null } | null | undefined,
): string {
  return [person?.first_name, person?.last_name].filter(Boolean).join(" ")
}

/** "Jamie Lee (Sibling) · 555-987-6543", leaving out whatever isn't set. */
export function emergencyContactLine(volunteer: {
  emergency_contact_name: string | null
  emergency_contact_relationship: string | null
  emergency_contact_phone: string | null
}): string {
  const relationship = volunteer.emergency_contact_relationship && `(${volunteer.emergency_contact_relationship})`
  const who = [volunteer.emergency_contact_name, relationship].filter(Boolean).join(" ")
  return [who, volunteer.emergency_contact_phone].filter(Boolean).join(" · ")
}

export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

const tableDateFormat = new Intl.DateTimeFormat("en-CA", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  timeZone: DISPLAY_TIME_ZONE,
})

/** "Dec 04, 2026", the two-digit-day form Figma's data tables use, or a dash for a missing date. */
export function formatTableDate(iso: string | null | undefined): string {
  return iso ? tableDateFormat.format(new Date(iso)) : "—"
}

// A calendar date has no time zone: read and written as UTC so it never shifts a day.
const calendarDateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" })

/** A date column such as a date of birth ("1990-02-02") as "Feb 2, 1990", or a dash. */
export function formatCalendarDate(ymd: string | null | undefined): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "—"
  return calendarDateFormat.format(new Date(`${ymd}T00:00:00Z`))
}

/** "2.4 MB"; under 0.1 MB it reads in KB, so a small file doesn't show as "0.0 MB". */
export function formatFileSize(bytes: number): string {
  const megabytes = bytes / (1024 * 1024)
  if (megabytes >= 0.1) return `${megabytes.toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
