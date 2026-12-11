import { describe, expect, it } from "vitest"

import { creditedHours, formatImpactHours } from "./hours"

// A 3 hour event.
const event = { starts_at: "2026-10-01T14:00:00Z", ends_at: "2026-10-01T17:00:00Z" }

describe("creditedHours", () => {
  it("counts the hours staff set for the signup", () => {
    expect(creditedHours({ ...event, attendance_status: "attended", hours: 1.5 })).toBe(1.5)
  })

  it("counts the event's length when no hours are set", () => {
    expect(creditedHours({ ...event, attendance_status: "attended", hours: null })).toBe(3)
  })

  it("keeps an explicit 0 rather than falling back to the event's length", () => {
    expect(creditedHours({ ...event, attendance_status: "attended", hours: 0 })).toBe(0)
  })

  it("counts nothing for a no-show or a signup without attendance", () => {
    expect(creditedHours({ ...event, attendance_status: "no_show", hours: null })).toBe(0)
    expect(creditedHours({ ...event, attendance_status: null, hours: null })).toBe(0)
  })
})

describe("formatImpactHours", () => {
  it("rounds to one decimal and drops a trailing zero", () => {
    expect(formatImpactHours(242)).toBe("242")
    expect(formatImpactHours(2.46)).toBe("2.5")
    expect(formatImpactHours(4 / 3)).toBe("1.3")
  })
})
