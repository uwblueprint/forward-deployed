import { describe, expect, it } from "vitest"

import { repeatProblem, seriesOccurrences } from "./eventSeries"
import { toZonedInput } from "./formatEvent"

// 9:00–12:00 on the organization's clock (Toronto, EST in winter).
const first = {
  starts_at: "2027-01-04T14:00:00.000Z",
  ends_at: "2027-01-04T17:00:00.000Z",
  registration_deadline: "2027-01-03T14:00:00.000Z",
}

const startsOn = (dates: { starts_at: string }[]) => dates.map((date) => toZonedInput(date.starts_at))

describe("seriesOccurrences", () => {
  it("repeats weekly for a number of events, the first included", () => {
    const dates = seriesOccurrences(first, { frequency: "weekly", count: 3 })
    expect(dates[0]).toEqual(first)
    expect(startsOn(dates)).toEqual(["2027-01-04T09:00", "2027-01-11T09:00", "2027-01-18T09:00"])
    expect(dates[2]).toEqual({
      starts_at: "2027-01-18T14:00:00.000Z",
      ends_at: "2027-01-18T17:00:00.000Z",
      registration_deadline: "2027-01-17T14:00:00.000Z",
    })
  })

  it("repeats daily and every 2 weeks until a day, inclusive", () => {
    expect(startsOn(seriesOccurrences(first, { frequency: "daily", untilDate: "2027-01-06" }))).toEqual([
      "2027-01-04T09:00",
      "2027-01-05T09:00",
      "2027-01-06T09:00",
    ])
    expect(startsOn(seriesOccurrences(first, { frequency: "biweekly", untilDate: "2027-02-01" }))).toEqual([
      "2027-01-04T09:00",
      "2027-01-18T09:00",
      "2027-02-01T09:00",
    ])
  })

  it("keeps the clock time across a daylight saving change", () => {
    // March 14, 2027: Toronto moves from EST to EDT.
    const march = { starts_at: "2027-03-13T23:00:00.000Z", ends_at: "2027-03-14T01:00:00.000Z", registration_deadline: null }
    const [, next] = seriesOccurrences(march, { frequency: "daily", count: 2 })
    expect(toZonedInput(next.starts_at)).toBe("2027-03-14T18:00")
    expect(next.starts_at).toBe("2027-03-14T22:00:00.000Z")
    expect(next.registration_deadline).toBeNull()
  })

  it("keeps the day of the month, or the month's last day when it is shorter", () => {
    const jan31 = { starts_at: "2027-01-31T14:00:00.000Z", ends_at: "2027-01-31T15:00:00.000Z", registration_deadline: null }
    expect(startsOn(seriesOccurrences(jan31, { frequency: "monthly", count: 4 }))).toEqual([
      "2027-01-31T09:00",
      "2027-02-28T09:00",
      "2027-03-31T09:00",
      "2027-04-30T09:00",
    ])
  })

  it("stops one past the limit so callers can tell a series is too long", () => {
    expect(seriesOccurrences(first, { frequency: "daily", untilDate: "2028-01-01" })).toHaveLength(53)
  })
})

describe("repeatProblem", () => {
  it("accepts a series that ends after the first date and within 52 events", () => {
    expect(repeatProblem(first, { frequency: "weekly", count: 52 })).toBeNull()
    expect(repeatProblem(first, { frequency: "weekly", untilDate: "2027-12-31" })).toBeNull()
  })

  it("refuses an end date on or before the first date", () => {
    expect(repeatProblem(first, { frequency: "weekly", untilDate: "2027-01-04" })).toBe(
      "Choose an end date after the event's first date"
    )
  })

  it("refuses more than 52 events", () => {
    expect(repeatProblem(first, { frequency: "daily", untilDate: "2027-03-31" })).toBe(
      "A series can have at most 52 events. Choose an earlier end date."
    )
  })
})
