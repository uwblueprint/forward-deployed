import { describe, expect, it } from "vitest"

import { daysSince, formatDays, nextPendingApplicationId } from "./format"

const queue = [
  { id: "p1", status: "pending" },
  { id: "p2", status: "pending" },
  { id: "p3", status: "pending" },
  { id: "a1", status: "approved" },
  { id: "r1", status: "rejected" },
]

describe("nextPendingApplicationId", () => {
  it("returns the next pending application in queue order", () => {
    expect(nextPendingApplicationId(queue, "p1")).toBe("p2")
    expect(nextPendingApplicationId(queue, "p2")).toBe("p3")
  })

  it("wraps from the last pending application to the first", () => {
    expect(nextPendingApplicationId(queue, "p3")).toBe("p1")
  })

  it("never returns the current application or a decided one", () => {
    expect(nextPendingApplicationId([{ id: "p1", status: "pending" }, ...queue.slice(3)], "p1")).toBeNull()
    expect(nextPendingApplicationId(queue.slice(3), "a1")).toBeNull()
  })

  it("keeps the current application's place even after someone else decided it", () => {
    const decided = queue.map((a) => (a.id === "p2" ? { ...a, status: "approved" } : a))
    expect(nextPendingApplicationId(decided, "p2")).toBe("p3")
  })

  it("starts from the top when the current application is not in the list", () => {
    expect(nextPendingApplicationId(queue, "missing")).toBe("p1")
  })
})

describe("daysSince", () => {
  const now = Date.parse("2026-11-20T15:00:00.000Z")

  it("counts whole days and never goes negative", () => {
    expect(daysSince("2026-11-20T15:00:00.000Z", now)).toBe(0)
    expect(daysSince("2026-11-19T15:00:01.000Z", now)).toBe(0)
    expect(daysSince("2026-11-19T15:00:00.000Z", now)).toBe(1)
    expect(daysSince("2026-11-11T14:00:00.000Z", now)).toBe(9)
    expect(daysSince("2026-11-21T15:00:00.000Z", now)).toBe(0)
  })
})

describe("formatDays", () => {
  it.each([
    [0, "Today"],
    [1, "1 day"],
    [9, "9 days"],
  ])("%d -> %s", (days, text) => {
    expect(formatDays(days)).toBe(text)
  })
})
