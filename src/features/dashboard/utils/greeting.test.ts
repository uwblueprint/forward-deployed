import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getGreeting } from "./greeting"

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

// All instants below are expressed in UTC; EST is UTC-5 outside DST.
describe("getGreeting", () => {
  it("says Good Morning just before the morning/afternoon boundary", () => {
    vi.setSystemTime(new Date("2026-01-15T16:59:00.000Z")) // 11:59 EST
    expect(getGreeting("Famay")).toBe("Good Morning, Famay")
  })

  it("says Good Afternoon right at the morning/afternoon boundary", () => {
    vi.setSystemTime(new Date("2026-01-15T17:00:00.000Z")) // 12:00 EST
    expect(getGreeting("Famay")).toBe("Good Afternoon, Famay")
  })

  it("says Good Afternoon just before the afternoon/evening boundary", () => {
    vi.setSystemTime(new Date("2026-01-15T21:59:00.000Z")) // 16:59 EST
    expect(getGreeting("Famay")).toBe("Good Afternoon, Famay")
  })

  it("says Good Evening right at the afternoon/evening boundary", () => {
    vi.setSystemTime(new Date("2026-01-15T22:00:00.000Z")) // 17:00 EST
    expect(getGreeting("Famay")).toBe("Good Evening, Famay")
  })

  it("uses DISPLAY_TIME_ZONE rather than the server's own UTC clock", () => {
    // 2026-01-15T16:00:00Z is 16:00 UTC (afternoon there), but it's still
    // 2026-01-15T11:00 EST - morning in Toronto.
    vi.setSystemTime(new Date("2026-01-15T16:00:00.000Z"))
    expect(getGreeting("Alex")).toBe("Good Morning, Alex")
  })

  it("accepts an explicit `now` instead of reading the clock", () => {
    expect(getGreeting("Famay", new Date("2026-01-15T12:00:00.000Z"))).toBe("Good Morning, Famay") // 7:00 EST
  })
})
