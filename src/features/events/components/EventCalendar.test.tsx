import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { EventCalendar } from "./EventCalendar"
import { NOW, testEvent } from "./testEvent"

// NOW is Nov 19, 2026 in Toronto.
const at = (id: string, title: string, startsAt: string) =>
  testEvent({ id, title, starts_at: startsAt, ends_at: new Date(Date.parse(startsAt) + 2 * 60 * 60 * 1000).toISOString() })

describe("EventCalendar", () => {
  it("lays out the month Sunday first and marks today", () => {
    render(<EventCalendar month="2026-11" events={[]} now={NOW} eligible />)

    const table = screen.getByRole("table", { name: "Events in November 2026" })
    expect(within(table).getAllByRole("columnheader").map((header) => header.getAttribute("aria-label"))).toEqual([
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ])
    expect(screen.getByText("(today)").closest("time")).toHaveAttribute("dateTime", "2026-11-19")
  })

  it("shows each event as a tile with its start time and status in its name", () => {
    render(
      <EventCalendar
        month="2026-11"
        events={[at("e1", "Food drive", "2026-11-24T14:00:00.000Z")]}
        now={NOW}
        eligible
        registeredEventIds={["e1"]}
      />
    )

    const tile = screen.getByRole("link", { name: /Food drive/ })
    expect(tile).toHaveAttribute("href", "/events/e1")
    expect(tile).toHaveTextContent("9 AM")
    expect(tile).toHaveTextContent("Registered")
  })

  it("collapses a busy day into one tile and N more, which lists them all", async () => {
    const user = userEvent.setup()
    render(
      <EventCalendar
        month="2026-11"
        events={[
          at("a", "Morning shift", "2026-11-24T14:00:00.000Z"),
          at("b", "Lunch shift", "2026-11-24T17:00:00.000Z"),
          at("c", "Evening shift", "2026-11-24T23:00:00.000Z"),
        ]}
        now={NOW}
        eligible
      />
    )

    expect(screen.getByRole("link", { name: /Morning shift/ })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /Evening shift/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "2 more events on Tuesday, November 24, 2026" }))
    const day = await screen.findByRole("list", { name: "Events on Tuesday, November 24, 2026" })
    expect(within(day).getAllByRole("link")).toHaveLength(3)

    await user.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("list", { name: "Events on Tuesday, November 24, 2026" })).not.toBeInTheDocument()
  })

  it("leaves the neighbouring months' days empty", () => {
    render(
      <EventCalendar month="2026-11" events={[at("dec", "December event", "2026-12-02T15:00:00.000Z")]} now={NOW} eligible />
    )

    expect(screen.queryByRole("link", { name: /December event/ })).not.toBeInTheDocument()
  })
})
