import { describe, expect, it } from "vitest"

import { fromZonedInput, toZonedInput } from "./formatEvent"

describe("toZonedInput", () => {
  it("shows an instant on the Toronto clock, in winter and in summer", () => {
    expect(toZonedInput("2026-12-05T14:00:00.000Z")).toBe("2026-12-05T09:00")
    expect(toZonedInput("2026-07-05T14:00:00.000Z")).toBe("2026-07-05T10:00")
  })

  it("crosses midnight", () => {
    expect(toZonedInput("2026-12-06T03:30:00.000Z")).toBe("2026-12-05T22:30")
  })

  it("returns nothing for a value that isn't a date", () => {
    expect(toZonedInput("soon")).toBe("")
  })
})

describe("fromZonedInput", () => {
  it("reads the value on the Toronto clock", () => {
    expect(fromZonedInput("2026-12-05T09:00")).toBe("2026-12-05T14:00:00.000Z")
    expect(fromZonedInput("2026-07-05T10:00")).toBe("2026-07-05T14:00:00.000Z")
  })

  it("lands on the right side of a clock change", () => {
    // Clocks go forward at 2:00 on 2026-03-08 and back at 2:00 on 2026-11-01.
    expect(fromZonedInput("2026-03-08T01:30")).toBe("2026-03-08T06:30:00.000Z")
    expect(fromZonedInput("2026-03-08T03:30")).toBe("2026-03-08T07:30:00.000Z")
    expect(fromZonedInput("2026-11-01T03:30")).toBe("2026-11-01T08:30:00.000Z")
  })

  it("round-trips", () => {
    for (const iso of ["2026-01-15T17:45:00.000Z", "2026-08-30T02:15:00.000Z", "2026-11-01T12:00:00.000Z"]) {
      expect(fromZonedInput(toZonedInput(iso))).toBe(iso)
    }
  })

  it("rejects anything that isn't a date and time", () => {
    expect(fromZonedInput("")).toBeNull()
    expect(fromZonedInput("2026-12-05")).toBeNull()
    expect(fromZonedInput("2026-13-40T09:00")).toBeNull()
  })
})
