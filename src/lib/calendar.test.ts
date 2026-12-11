import { describe, expect, it } from "vitest"

import {
  CALENDAR_KEY_STEPS,
  addMonths,
  formatLongDay,
  formatMonth,
  isCalendarDay,
  monthSpan,
  monthWeeks,
} from "./calendar"

describe("calendar days", () => {
  it("steps months across a year end", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01")
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(monthSpan("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" })
  })

  it("covers a month in whole Sunday-first weeks", () => {
    const weeks = monthWeeks("2026-11")
    // November 2026 starts on a Sunday and ends on a Monday.
    expect(weeks[0][0]).toBe("2026-11-01")
    expect(weeks.at(-1)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"])
    expect(weeks.every((week) => week.length === 7)).toBe(true)
  })

  it("accepts only real dates", () => {
    expect(isCalendarDay("2026-02-28")).toBe(true)
    expect(isCalendarDay("2026-02-30")).toBe(false)
    expect(isCalendarDay("2026-13-01")).toBe(false)
    expect(isCalendarDay("2026-1-01")).toBe(false)
  })

  it("moves a month with PageDown, keeping the date or the shorter month's last day", () => {
    expect(CALENDAR_KEY_STEPS.PageDown("2026-01-31", false)).toBe("2026-02-28")
    expect(CALENDAR_KEY_STEPS.PageUp("2026-03-15", true)).toBe("2025-03-15")
    expect(CALENDAR_KEY_STEPS.Home("2026-11-19", false)).toBe("2026-11-15")
  })

  it("formats days and months", () => {
    expect(formatLongDay("2026-11-14")).toBe("Saturday, November 14, 2026")
    expect(formatMonth("2026-11")).toBe("November 2026")
  })
})
