import { describe, expect, it } from "vitest"

import {
  formatCompactTimeRange,
  formatEventDate,
  formatEventDateTime,
  formatEventHours,
  formatFileSize,
  formatHours,
  formatLongDate,
} from "./formatStaffEvent"

describe("formatCompactTimeRange", () => {
  it("says the period once when both ends share it", () => {
    expect(formatCompactTimeRange({ starts_at: "2026-10-15T22:00:00Z", ends_at: "2026-10-16T00:00:00Z" })).toBe(
      "6:00–8:00 PM EDT"
    )
  })

  it("says both periods when the event crosses noon", () => {
    expect(formatCompactTimeRange({ starts_at: "2026-10-15T14:00:00Z", ends_at: "2026-10-15T16:00:00Z" })).toBe(
      "10:00 AM–12:00 PM EDT"
    )
  })

  it("names both zones when the clocks change during the event", () => {
    expect(formatCompactTimeRange({ starts_at: "2026-11-01T05:00:00Z", ends_at: "2026-11-01T07:00:00Z" })).toBe(
      "1:00 AM EDT–2:00 AM EST"
    )
  })
})

describe("formatLongDate", () => {
  it("gives the weekday and date on the organization's clock", () => {
    expect(formatLongDate("2026-11-10T15:00:00Z")).toBe("Tuesday, Nov 10, 2026")
    // 11 PM in Toronto is already the next day in UTC.
    expect(formatLongDate("2026-11-11T04:00:00Z")).toBe("Tuesday, Nov 10, 2026")
  })
})

describe("formatEventDate", () => {
  it("gives one day, or both for an event that runs past midnight", () => {
    expect(formatEventDate({ starts_at: "2026-11-21T15:00:00Z", ends_at: "2026-11-21T17:00:00Z" })).toBe(
      "Saturday, Nov 21, 2026"
    )
    expect(formatEventDate({ starts_at: "2026-11-21T03:00:00Z", ends_at: "2026-11-21T06:00:00Z" })).toBe(
      "Friday, Nov 20, 2026 to Saturday, Nov 21, 2026"
    )
  })
})

describe("formatEventDateTime", () => {
  it("gives date and time with a plain space before the period", () => {
    expect(formatEventDateTime("2026-11-21T01:00:00Z")).toBe("Nov 20, 2026, 8:00 PM")
  })
})

describe("formatEventHours", () => {
  it("gives the event's length in hours, to two places at most", () => {
    expect(formatEventHours({ starts_at: "2026-11-21T15:00:00Z", ends_at: "2026-11-21T17:00:00Z" })).toBe("2")
    expect(formatEventHours({ starts_at: "2026-11-21T15:00:00Z", ends_at: "2026-11-21T16:30:00Z" })).toBe("1.5")
    expect(formatEventHours({ starts_at: "2026-11-21T15:00:00Z", ends_at: "2026-11-21T16:20:00Z" })).toBe("1.33")
  })
})

describe("formatHours", () => {
  it("rounds to two places and drops trailing zeros", () => {
    expect(formatHours(2)).toBe("2")
    expect(formatHours(1.25)).toBe("1.25")
    expect(formatHours(4 / 3)).toBe("1.33")
  })
})

describe("formatFileSize", () => {
  it("reads in MB, or KB for small files", () => {
    expect(formatFileSize(2.4 * 1024 * 1024)).toBe("2.4 MB")
    expect(formatFileSize(20 * 1024)).toBe("20 KB")
    expect(formatFileSize(10)).toBe("1 KB")
  })
})
