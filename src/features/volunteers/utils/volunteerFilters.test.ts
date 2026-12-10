import { describe, expect, it } from "vitest"

import type { VolunteerWithUser } from "@/lib/adapters"
import { MOCK_VOLUNTEERS } from "@/lib/adapters/mock"

import type { VolunteerAnswers } from "../api/volunteerAnswers"
import {
  activeFilterCount,
  answerValues,
  filterOptions,
  matchesFilters,
  NO_FILTERS,
  normalizeLocation,
  toggleValue,
  type VolunteerFilters,
} from "./volunteerFilters"

function volunteer(fields: Partial<VolunteerWithUser>): VolunteerWithUser {
  return { ...MOCK_VOLUNTEERS[0], user: null, availability: [], skills: [], location: null, ...fields }
}

const zara = volunteer({
  id: "v1",
  status: "approved",
  location: " Kitchener,  ON ",
  skills: ["Driving", "First aid"],
  availability: [
    { weekday: "monday", shift: "morning" },
    { weekday: "wednesday", shift: "evening" },
  ],
})
const maya = volunteer({
  id: "v2",
  status: "pending",
  location: "Waterloo, ON",
  skills: ["Cooking"],
  availability: [{ weekday: "monday", shift: "evening" }],
})

const answers: VolunteerAnswers = {
  questions: [
    { id: "q1", question: "Do you drive?", fieldType: "checkbox" },
    { id: "q2", question: "Why us?", fieldType: "textarea" },
    { id: "q3", question: "Languages", fieldType: "multiselect" },
    { id: "q4", question: "Unanswered", fieldType: "select" },
  ],
  byVolunteer: {
    v1: { q1: true, q2: "To help", q3: ["English", "French"] },
    v2: { q1: false, q3: ["English"] },
  },
}

const filters = (patch: Partial<VolunteerFilters>): VolunteerFilters => ({ ...NO_FILTERS, ...patch })

describe("filterOptions", () => {
  it("offers only values someone has, tidied and in order, and leaves prose answers out", () => {
    const options = filterOptions([zara, maya], answers)
    expect(options.locations).toEqual(["Kitchener, ON", "Waterloo, ON"])
    expect(options.skills).toEqual(["Cooking", "Driving", "First aid"])
    expect(options.questions).toEqual([
      { id: "q1", question: "Do you drive?", fieldType: "checkbox", values: ["No", "Yes"] },
      { id: "q3", question: "Languages", fieldType: "multiselect", values: ["English", "French"] },
    ])
  })

  it("has no custom fields without answers", () => {
    expect(filterOptions([zara]).questions).toEqual([])
  })
})

describe("matchesFilters", () => {
  it("matches everyone with nothing ticked", () => {
    expect(matchesFilters(zara, NO_FILTERS)).toBe(true)
  })

  it("matches any ticked value within a kind", () => {
    expect(matchesFilters(zara, filters({ statuses: ["approved", "rejected"] }))).toBe(true)
    expect(matchesFilters(maya, filters({ statuses: ["approved"] }))).toBe(false)
    expect(matchesFilters(zara, filters({ skills: ["Cooking", "First aid"] }))).toBe(true)
    expect(matchesFilters(zara, filters({ locations: ["Kitchener, ON"] }))).toBe(true)
  })

  it("needs every kind that has something ticked", () => {
    expect(matchesFilters(zara, filters({ statuses: ["approved"], skills: ["Cooking"] }))).toBe(false)
  })

  it("needs the day and the time in the same slot", () => {
    expect(matchesFilters(zara, filters({ weekdays: ["monday"], shifts: ["evening"] }))).toBe(false)
    expect(matchesFilters(maya, filters({ weekdays: ["monday"], shifts: ["evening"] }))).toBe(true)
    expect(matchesFilters(zara, filters({ shifts: ["evening"] }))).toBe(true)
  })

  it("matches custom-field answers, including each item of a list", () => {
    expect(matchesFilters(zara, filters({ answers: { q1: ["Yes"] } }), answers.byVolunteer.v1)).toBe(true)
    expect(matchesFilters(maya, filters({ answers: { q1: ["Yes"] } }), answers.byVolunteer.v2)).toBe(false)
    expect(matchesFilters(maya, filters({ answers: { q3: ["English"] } }), answers.byVolunteer.v2)).toBe(true)
    expect(matchesFilters(maya, filters({ answers: { q3: ["French"] } }), undefined)).toBe(false)
  })
})

describe("helpers", () => {
  it("counts every ticked value", () => {
    expect(activeFilterCount(filters({ statuses: ["approved"], weekdays: ["monday"], answers: { q1: ["Yes", "No"] } }))).toBe(4)
  })

  it("tidies a location and drops a blank one", () => {
    expect(normalizeLocation("  Kitchener,   ON ")).toBe("Kitchener, ON")
    expect(normalizeLocation("   ")).toBeNull()
    expect(normalizeLocation(null)).toBeNull()
  })

  it("turns an answer into the values a filter can tick", () => {
    expect(answerValues(true)).toEqual(["Yes"])
    expect(answerValues(["A", " B "])).toEqual(["A", "B"])
    expect(answerValues(3)).toEqual(["3"])
    expect(answerValues({ nested: 1 })).toEqual([])
    expect(answerValues(null)).toEqual([])
  })

  it("toggles a value in or out of a list", () => {
    expect(toggleValue(["a"], "b")).toEqual(["a", "b"])
    expect(toggleValue(["a", "b"], "a")).toEqual(["b"])
  })
})
