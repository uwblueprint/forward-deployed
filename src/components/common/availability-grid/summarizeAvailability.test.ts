import { describe, expect, it } from "vitest"

import { summarizeAvailability } from "./summarizeAvailability"

describe("summarizeAvailability", () => {
  it("returns an empty string for no slots", () => {
    expect(summarizeAvailability([])).toBe("")
  })

  it("formats a single slot as 'Day Shift'", () => {
    expect(summarizeAvailability([{ weekday: "monday", shift: "morning" }])).toBe("Mon AM")
  })

  it("orders by weekday first, then shift, regardless of input order", () => {
    const result = summarizeAvailability([
      { weekday: "friday", shift: "evening" },
      { weekday: "monday", shift: "afternoon" },
      { weekday: "monday", shift: "morning" },
    ])

    expect(result).toBe("Mon AM, Mon PM, Fri Eve")
  })
})
