import { describe, expect, it } from "vitest"

import { NOW, testEvent } from "../components/testEvent"
import { calendarEvents, discoverEvents, isEventOver } from "./volunteerEvents"

const DAY = 24 * 60 * 60 * 1000
const iso = (ms: number) => new Date(ms).toISOString()
// An event that ran `daysAgo` days before NOW, for two hours.
const past = (id: string, daysAgo: number) =>
  testEvent({ id, starts_at: iso(NOW - daysAgo * DAY), ends_at: iso(NOW - daysAgo * DAY + 2 * 60 * 60 * 1000) })
const soon = (id: string, daysAhead: number) =>
  testEvent({ id, starts_at: iso(NOW + daysAhead * DAY), ends_at: iso(NOW + daysAhead * DAY + 2 * 60 * 60 * 1000) })
const running = testEvent({ id: "running", starts_at: iso(NOW - 60 * 60 * 1000), ends_at: iso(NOW + 60 * 60 * 1000) })

describe("isEventOver", () => {
  it("is true for a completed event or a published one that has ended", () => {
    expect(isEventOver(testEvent({ status: "completed" }), NOW)).toBe(true)
    expect(isEventOver(past("p", 2), NOW)).toBe(true)
    expect(isEventOver(soon("s", 2), NOW)).toBe(false)
    expect(isEventOver(running, NOW)).toBe(false)
    expect(isEventOver({ ...past("c", 2), status: "cancelled" }, NOW)).toBe(false)
  })
})

describe("discoverEvents", () => {
  it("lists upcoming events soonest first, then recent past events newest first", () => {
    const events = [past("old", 45), past("week", 7), soon("later", 9), running, past("yesterday", 1), soon("next", 2)]
    expect(discoverEvents(events, NOW).map((event) => event.id)).toEqual(["next", "later", "yesterday", "week"])
  })

  it("keeps older past events when a date range is chosen", () => {
    expect(discoverEvents([past("old", 45)], NOW, { dated: true }).map((event) => event.id)).toEqual(["old"])
  })

  it("leaves out cancelled and draft events", () => {
    const events = [{ ...soon("cancelled", 2), status: "cancelled" as const }, { ...soon("draft", 2), status: "draft" as const }]
    expect(discoverEvents(events, NOW)).toEqual([])
  })
})

describe("calendarEvents", () => {
  it("shows a running event only to a volunteer with a spot, and never a cancelled one", () => {
    const events = [running, soon("next", 2), { ...soon("cancelled", 3), status: "cancelled" as const }, past("done", 3)]
    expect(calendarEvents(events, NOW, []).map((event) => event.id)).toEqual(["next", "done"])
    expect(calendarEvents(events, NOW, ["running"]).map((event) => event.id)).toEqual(["running", "next", "done"])
  })
})
