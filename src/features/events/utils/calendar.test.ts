import { describe, expect, it } from "vitest"

import {
  addMonths,
  eventsByDay,
  formatDayRange,
  formatLongDay,
  formatMonth,
  formatTileTime,
  isCalendarMonth,
  monthBounds,
  monthWeeks,
  monthAround,
  weekAround,
  zonedDay,
} from "./calendar"

describe("calendar helpers", () => {
  it("reads the day on Toronto's calendar, not UTC's", () => {
    // 2am UTC on Nov 20 is still the evening of Nov 19 in Toronto.
    expect(zonedDay("2026-11-20T02:00:00.000Z")).toBe("2026-11-19")
    expect(zonedDay("2026-11-20T06:00:00.000Z")).toBe("2026-11-20")
  })

  it("steps months across a year end", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01")
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(isCalendarMonth("2026-13")).toBe(false)
    expect(isCalendarMonth("2026-11")).toBe(true)
  })

  it("covers a month in whole Sunday-first weeks", () => {
    const weeks = monthWeeks("2026-11")
    // November 2026 starts on a Sunday and ends on a Monday.
    expect(weeks[0][0]).toBe("2026-11-01")
    expect(weeks.at(-1)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"])
    expect(weeks.every((week) => week.length === 7)).toBe(true)
  })

  it("gives the query bounds of a month in Toronto time", () => {
    expect(monthBounds("2026-11")).toEqual({
      startsAfter: "2026-11-01T04:00:00.000Z",
      startsBefore: "2026-12-01T04:59:59.999Z",
    })
  })

  it("runs this week Monday to Sunday and this month first to last day", () => {
    expect(weekAround("2026-11-19")).toEqual({ from: "2026-11-16", to: "2026-11-22" })
    // A Sunday belongs to the week that started the Monday before.
    expect(weekAround("2026-11-22")).toEqual({ from: "2026-11-16", to: "2026-11-22" })
    expect(monthAround("2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" })
  })

  it("formats days, ranges, months and tile times", () => {
    expect(formatDayRange("2026-11-17", "2026-11-22")).toBe("Nov 17 → Nov 22")
    expect(formatDayRange("2026-11-17", "2026-11-17")).toBe("Nov 17")
    expect(formatDayRange("2026-11-17", "")).toBe("From Nov 17")
    expect(formatDayRange("", "2026-11-22")).toBe("Until Nov 22")
    expect(formatLongDay("2026-11-14")).toBe("Saturday, November 14, 2026")
    expect(formatMonth("2026-11")).toBe("November 2026")
    expect(formatTileTime({ starts_at: "2026-11-14T14:00:00.000Z" })).toBe("9 AM")
    expect(formatTileTime({ starts_at: "2026-11-14T23:30:00.000Z" })).toBe("6:30 PM")
  })

  it("groups events by their Toronto start day, in start order", () => {
    const late = { id: "late", starts_at: "2026-11-14T23:00:00.000Z" }
    const early = { id: "early", starts_at: "2026-11-14T14:00:00.000Z" }
    const nextDay = { id: "next", starts_at: "2026-11-16T03:00:00.000Z" }
    const days = eventsByDay([late, nextDay, early])
    expect(days.get("2026-11-14")?.map((event) => event.id)).toEqual(["early", "late"])
    // 3am UTC on the 16th is the evening of the 15th in Toronto.
    expect(days.get("2026-11-15")?.map((event) => event.id)).toEqual(["next"])
  })
})
