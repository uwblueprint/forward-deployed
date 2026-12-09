import { describe, expect, it } from "vitest"

import { groupEventsByMonth, isPastEvent, matchesEventSearch, splitEventsByTime } from "./groupEvents"

const NOW = Date.parse("2026-11-19T12:00:00.000Z")

function event(id: string, starts_at: string, status: "draft" | "published" | "cancelled" | "completed" = "published") {
  const ends_at = new Date(Date.parse(starts_at) + 2 * 60 * 60 * 1000).toISOString()
  return { id, status, starts_at, ends_at }
}

describe("isPastEvent", () => {
  it("is past once the end time has gone by", () => {
    expect(isPastEvent(event("a", "2026-11-19T09:00:00.000Z"), NOW)).toBe(true)
    expect(isPastEvent(event("a", "2026-11-19T11:00:00.000Z"), NOW)).toBe(false)
  })

  it("treats completed and cancelled events as past even with a future date", () => {
    expect(isPastEvent(event("a", "2026-12-01T15:00:00.000Z", "cancelled"), NOW)).toBe(true)
    expect(isPastEvent(event("a", "2026-12-01T15:00:00.000Z", "completed"), NOW)).toBe(true)
    expect(isPastEvent(event("a", "2026-12-01T15:00:00.000Z", "draft"), NOW)).toBe(false)
  })
})

describe("splitEventsByTime", () => {
  it("orders upcoming soonest first and past most recent first", () => {
    const { upcoming, past } = splitEventsByTime(
      [
        event("later", "2026-12-20T15:00:00.000Z"),
        event("old", "2026-10-01T15:00:00.000Z"),
        event("soon", "2026-11-25T15:00:00.000Z"),
        event("recent", "2026-11-10T15:00:00.000Z"),
      ],
      NOW
    )
    expect(upcoming.map((e) => e.id)).toEqual(["soon", "later"])
    expect(past.map((e) => e.id)).toEqual(["recent", "old"])
  })
})

describe("groupEventsByMonth", () => {
  it("groups consecutive events by month and adds the year only when it differs", () => {
    const months = groupEventsByMonth(
      [
        event("a", "2026-11-25T15:00:00.000Z"),
        event("b", "2026-11-28T15:00:00.000Z"),
        event("c", "2026-12-05T15:00:00.000Z"),
        event("d", "2027-01-09T15:00:00.000Z"),
      ],
      NOW
    )
    expect(months.map((m) => [m.label, m.events.map((e) => e.id)])).toEqual([
      ["November", ["a", "b"]],
      ["December", ["c"]],
      ["January 2027", ["d"]],
    ])
  })

  it("uses the event time zone for the month boundary", () => {
    // 03:00 UTC on Dec 1 is still Nov 30 in Toronto.
    expect(groupEventsByMonth([event("a", "2026-12-01T03:00:00.000Z")], NOW)[0].label).toBe("November")
  })
})

describe("matchesEventSearch", () => {
  const target = { title: "Community Food Pantry Sort", location: "Eastside Hub", category: null }

  it("matches the title, location or category, ignoring case and outer spaces", () => {
    expect(matchesEventSearch(target, "  pantry ")).toBe(true)
    expect(matchesEventSearch(target, "EASTSIDE")).toBe(true)
    expect(matchesEventSearch(target, "gala")).toBe(false)
  })

  it("matches everything for an empty query", () => {
    expect(matchesEventSearch(target, "  ")).toBe(true)
  })
})
