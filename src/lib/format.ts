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
