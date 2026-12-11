import type { Shift, VolunteerStatus, VolunteerWithUser, Weekday } from "@/lib/adapters"
import type { Json } from "@/lib/supabase/database.types"

import type { AnswerQuestion, VolunteerAnswers } from "../api/volunteerAnswers"

/**
 * The directory's Filters menu (Figma "Volunteer Directory / Filter"). Within
 * one kind a volunteer matches any ticked value; across kinds they must
 * match every kind that has something ticked.
 */
export type VolunteerFilters = {
  statuses: VolunteerStatus[]
  weekdays: Weekday[]
  shifts: Shift[]
  locations: string[]
  skills: string[]
  /** Ticked answers per question id. */
  answers: Record<string, string[]>
}

export const NO_FILTERS: VolunteerFilters = {
  statuses: [],
  weekdays: [],
  shifts: [],
  locations: [],
  skills: [],
  answers: {},
}

/** How many answers are ticked, across every question. */
export function answerFilterCount(filters: VolunteerFilters): number {
  return Object.values(filters.answers).reduce((total, values) => total + values.length, 0)
}

/** How many values are ticked, across every kind. */
export function activeFilterCount(filters: VolunteerFilters): number {
  return (
    filters.statuses.length +
    filters.weekdays.length +
    filters.shifts.length +
    filters.locations.length +
    filters.skills.length +
    answerFilterCount(filters)
  )
}

/** Free-text location as one comparable value: trimmed, single-spaced. */
export function normalizeLocation(location: string | null): string | null {
  const text = location?.trim().replace(/\s+/g, " ")
  return text ? text : null
}

/** An answer as the values a filter can tick: each item of a list, "Yes"/"No", or the text. */
export function answerValues(answer: Json | undefined): string[] {
  if (answer === undefined || answer === null) return []
  if (Array.isArray(answer)) return answer.flatMap((item) => answerValues(item ?? undefined))
  if (typeof answer === "boolean") return [answer ? "Yes" : "No"]
  if (typeof answer === "object") return []
  const text = String(answer).trim()
  return text ? [text] : []
}

// Long-form answers ("Why do you want to volunteer?") are prose, not values to filter on.
const FILTERABLE_FIELD_TYPES = new Set(["text", "number", "date", "checkbox", "select", "multiselect"])

export type FilterOptions = {
  locations: string[]
  skills: string[]
  questions: (AnswerQuestion & { values: string[] })[]
}

const byText = (a: string, b: string) => a.localeCompare(b, "en", { sensitivity: "base" })

/** The values the menu offers: only ones some volunteer in the list actually has. */
export function filterOptions(volunteers: VolunteerWithUser[], answers?: VolunteerAnswers): FilterOptions {
  const locations = new Set<string>()
  const skills = new Set<string>()
  for (const volunteer of volunteers) {
    const location = normalizeLocation(volunteer.location)
    if (location) locations.add(location)
    for (const skill of volunteer.skills) if (skill.trim()) skills.add(skill.trim())
  }

  const questions = (answers?.questions ?? [])
    .filter((q) => FILTERABLE_FIELD_TYPES.has(q.fieldType))
    .map((q) => {
      const values = new Set<string>()
      for (const volunteer of volunteers) {
        for (const value of answerValues(answers?.byVolunteer[volunteer.id]?.[q.id])) values.add(value)
      }
      return { ...q, values: [...values].sort(byText) }
    })
    .filter((q) => q.values.length > 0)

  return { locations: [...locations].sort(byText), skills: [...skills].sort(byText), questions }
}

/** True when the volunteer matches every kind of filter that has something ticked. */
export function matchesFilters(
  volunteer: VolunteerWithUser,
  filters: VolunteerFilters,
  answers?: Record<string, Json>
): boolean {
  if (filters.statuses.length > 0 && !filters.statuses.includes(volunteer.status)) return false

  if (filters.weekdays.length > 0 || filters.shifts.length > 0) {
    const available = volunteer.availability.some(
      (slot) =>
        (filters.weekdays.length === 0 || filters.weekdays.includes(slot.weekday)) &&
        (filters.shifts.length === 0 || filters.shifts.includes(slot.shift))
    )
    if (!available) return false
  }

  if (filters.locations.length > 0) {
    const location = normalizeLocation(volunteer.location)
    if (!location || !filters.locations.includes(location)) return false
  }

  if (filters.skills.length > 0) {
    const skills = volunteer.skills.map((skill) => skill.trim())
    if (!filters.skills.some((skill) => skills.includes(skill))) return false
  }

  for (const [questionId, wanted] of Object.entries(filters.answers)) {
    if (wanted.length === 0) continue
    const values = answerValues(answers?.[questionId])
    if (!wanted.some((value) => values.includes(value))) return false
  }

  return true
}

/** Adds `value` to the list, or takes it out if it's there. */
export function toggleValue<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}
