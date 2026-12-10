import { describe, expect, it } from "vitest"

import { formatDayHeading } from "./formatDay"

describe("formatDayHeading", () => {
  it.each([
    ["2026-10-31T22:00:00.000Z", "October 31st"],
    ["2026-11-02T17:00:00.000Z", "November 2nd"],
    ["2026-11-03T17:00:00.000Z", "November 3rd"],
    ["2026-11-05T17:00:00.000Z", "November 5th"],
    ["2026-11-11T17:00:00.000Z", "November 11th"],
    ["2026-11-12T17:00:00.000Z", "November 12th"],
    ["2026-11-13T17:00:00.000Z", "November 13th"],
    ["2026-11-21T17:00:00.000Z", "November 21st"],
    ["2026-11-22T17:00:00.000Z", "November 22nd"],
    ["2026-11-23T17:00:00.000Z", "November 23rd"],
  ])("%s reads %s", (iso, expected) => {
    expect(formatDayHeading(iso)).toBe(expected)
  })

  it("uses the organization's day, not UTC's", () => {
    // 03:00 UTC on Nov 1 is still the evening of Oct 31 in Toronto.
    expect(formatDayHeading("2026-11-01T03:00:00.000Z")).toBe("October 31st")
  })
})
