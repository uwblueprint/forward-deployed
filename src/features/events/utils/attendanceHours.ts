/** Hours a staff member can credit one sign-up with: the database allows 0 to 24 (numeric(5, 2)). */
export const MAX_CREDITED_HOURS = 24

/** Quarter hours, so every value fits the column's two decimals exactly. */
export function isQuarterHour(hours: number): boolean {
  return Number.isInteger(hours * 4)
}

export function isValidHours(hours: number): boolean {
  return Number.isFinite(hours) && hours >= 0 && hours <= MAX_CREDITED_HOURS && isQuarterHour(hours)
}

export type ParsedHours = { ok: true; hours: number | null } | { ok: false; message: string }

/**
 * What staff typed in an Hours field. Blank means "the event's length" (null);
 * anything else must be 0 to 24 in quarter hours.
 */
export function parseHoursInput(text: string): ParsedHours {
  const trimmed = text.trim()
  if (trimmed === "") return { ok: true, hours: null }
  const hours = Number(trimmed)
  if (!isValidHours(hours)) {
    return { ok: false, message: "Enter hours from 0 to 24 in quarter hours, like 1.5 or 2.25." }
  }
  return { ok: true, hours }
}
