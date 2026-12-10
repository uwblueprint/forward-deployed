import { describe, expect, it } from "vitest"

import { isValidHours, parseHoursInput } from "./attendanceHours"

describe("parseHoursInput", () => {
  it("reads blank as the event's length", () => {
    expect(parseHoursInput("  ")).toEqual({ ok: true, hours: null })
  })

  it("takes 0 to 24 in quarter hours", () => {
    expect(parseHoursInput("2.25")).toEqual({ ok: true, hours: 2.25 })
    expect(parseHoursInput("0")).toEqual({ ok: true, hours: 0 })
    expect(parseHoursInput("24")).toEqual({ ok: true, hours: 24 })
  })

  it.each(["-1", "24.25", "1.1", "two"])("refuses %s", (text) => {
    expect(parseHoursInput(text)).toMatchObject({ ok: false, message: expect.stringContaining("quarter hours") })
  })
})

describe("isValidHours", () => {
  it("refuses numbers that aren't finite", () => {
    expect(isValidHours(Number.NaN)).toBe(false)
    expect(isValidHours(Number.POSITIVE_INFINITY)).toBe(false)
  })
})
