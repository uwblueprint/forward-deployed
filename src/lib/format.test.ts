import { describe, expect, it } from "vitest"

import { capitalize, formatDate, formatTableDate, fullName } from "./format"

describe("formatDate", () => {
  it("formats in the organization's time zone, not UTC", () => {
    // 03:30 UTC on the 10th is still the 9th in Toronto.
    expect(formatDate("2026-10-10T03:30:00Z")).toBe("Oct 9, 2026")
    expect(formatDate("2026-10-09T12:00:00Z")).toBe("Oct 9, 2026")
  })

  it("shows a dash for a missing date", () => {
    expect(formatDate(null)).toBe("—")
    expect(formatDate(undefined)).toBe("—")
  })
})

describe("fullName", () => {
  it("joins whichever names exist", () => {
    expect(fullName({ first_name: "Zara", last_name: "Ali" })).toBe("Zara Ali")
    expect(fullName({ first_name: "Zara", last_name: null })).toBe("Zara")
    expect(fullName({ first_name: null, last_name: "Ali" })).toBe("Ali")
    expect(fullName({ first_name: null, last_name: null })).toBe("")
    expect(fullName(null)).toBe("")
  })
})

describe("capitalize", () => {
  it("upper-cases the first letter only", () => {
    expect(capitalize("monday")).toBe("Monday")
    expect(capitalize("")).toBe("")
  })
})

describe("formatTableDate", () => {
  it("writes a table date the way Figma does, in the organization's zone", () => {
    expect(formatTableDate("2026-12-04T15:00:00Z")).toBe("Dec 04, 2026")
    expect(formatTableDate("2026-10-10T03:30:00Z")).toBe("Oct 09, 2026")
  })
})
