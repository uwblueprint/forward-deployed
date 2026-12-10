import { describe, expect, it } from "vitest"

import { creditedHours } from "./hours"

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
