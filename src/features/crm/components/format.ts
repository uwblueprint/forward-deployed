import { fullName } from "@/lib/format"

import type { ApplicationSummary } from "../api/applicationReview"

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

/** A pending application is overdue once it has waited longer than this. */
export const OVERDUE_AFTER_DAYS = 7

/** Whole days between `iso` and `now`, never negative. */
export function daysSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(iso)) / DAY_MS))
}

export function formatDays(days: number): string {
  if (days === 0) return "Today"
  return days === 1 ? "1 day" : `${days} days`
}

/** "Today", "1 day ago", "9 days ago". */
export function formatDaysAgo(days: number): string {
  return days === 0 ? "Today" : `${formatDays(days)} ago`
}

/** Still waiting on a decision after more than OVERDUE_AFTER_DAYS. */
export function isOverdue(application: Pick<ApplicationSummary, "status" | "submittedAt">, now: number): boolean {
  return application.status === "pending" && daysSince(application.submittedAt, now) > OVERDUE_AFTER_DAYS
}

export function applicantName(application: Pick<ApplicationSummary, "applicant">): string {
  return fullName(application.applicant) || application.applicant?.email || "Unknown applicant"
}
