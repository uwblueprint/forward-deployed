import type { Json } from "@/lib/supabase/database.types"

// Fixed locale and zone so server and client render the same text. Same zone as the volunteer profile.
const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "America/Toronto" })

export function formatDate(iso: string | null): string {
  return iso ? dateFormat.format(new Date(iso)) : "—"
}

export function fullName(person: { first_name: string | null; last_name: string | null } | null): string {
  return [person?.first_name, person?.last_name].filter(Boolean).join(" ")
}

export function formatAnswer(answer: Json | null): string {
  if (answer === null || answer === "" || (Array.isArray(answer) && answer.length === 0)) return "No answer"
  if (typeof answer === "boolean") return answer ? "Yes" : "No"
  if (Array.isArray(answer)) return answer.map(String).join(", ")
  return String(answer)
}

/**
 * The pending application to open after deciding `currentId`: the next one
 * after it in the queue's order, wrapping to the first. Null when nobody else
 * is waiting. `applications` is the queue as listApplications returns it.
 */
export function nextPendingApplicationId(
  applications: { id: string; status: string }[],
  currentId: string,
): string | null {
  const pending = applications.filter((a) => a.status === "pending" || a.id === currentId)
  const others = pending.filter((a) => a.id !== currentId)
  if (others.length === 0) return null
  const index = pending.findIndex((a) => a.id === currentId)
  // Not in the list (already decided elsewhere): start from the top.
  if (index === -1) return others[0].id
  return (pending[index + 1] ?? pending[0]).id
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole days between `iso` and `now`, never negative. */
export function daysSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / DAY_MS))
}

export function formatDays(days: number): string {
  if (days === 0) return "Today"
  return days === 1 ? "1 day" : `${days} days`
}
