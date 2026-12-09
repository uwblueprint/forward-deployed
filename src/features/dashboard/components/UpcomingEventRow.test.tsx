import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { formatEventTimeRange } from "@/features/events"

import { UpcomingEventRow } from "./UpcomingEventRow"
import type { UpcomingEvent } from "../api/upcomingEvents"

function event(overrides: Partial<UpcomingEvent> = {}): UpcomingEvent {
  return {
    id: "e1",
    title: "Riverfront Cleanup",
    starts_at: "2026-02-01T23:00:00.000Z",
    ends_at: "2026-02-02T01:00:00.000Z",
    location: "Eastside Community Hub, 120 Example Street",
    capacity: 10,
    registration_count: 8,
    ...overrides,
  }
}

describe("UpcomingEventRow", () => {
  it("renders the title and time range", () => {
    render(<UpcomingEventRow event={event()} />)
    expect(screen.getByText("Riverfront Cleanup")).toBeInTheDocument()
    expect(screen.getByText(formatEventTimeRange(event()))).toBeInTheDocument()
  })

  it("renders the location with a Google Maps link, labelled for screen readers", () => {
    render(<UpcomingEventRow event={event()} />)
    expect(screen.getByText("Eastside Community Hub, 120 Example Street")).toBeInTheDocument()
    const mapLink = screen.getByRole("link", {
      name: "Open Eastside Community Hub, 120 Example Street in Google Maps (opens in a new tab)",
    })
    expect(mapLink).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=Eastside%20Community%20Hub%2C%20120%20Example%20Street"
    )
    expect(mapLink).toHaveAttribute("target", "_blank")
  })

  it("omits the location row entirely when there is no location", () => {
    render(<UpcomingEventRow event={event({ location: null })} />)
    expect(screen.queryByRole("link", { name: /Google Maps/ })).toBeNull()
  })

  it("shows X/Y Volunteers when the event has a capacity", () => {
    render(<UpcomingEventRow event={event({ capacity: 10, registration_count: 8 })} />)
    expect(screen.getByText("8/10 Volunteers")).toBeInTheDocument()
  })

  it("shows a plain count when there is no capacity", () => {
    render(<UpcomingEventRow event={event({ capacity: null, registration_count: 8 })} />)
    expect(screen.getByText("8 Volunteers")).toBeInTheDocument()
  })

  it("uses the singular 'Volunteer' for exactly one registrant with no capacity", () => {
    render(<UpcomingEventRow event={event({ capacity: null, registration_count: 1 })} />)
    expect(screen.getByText("1 Volunteer")).toBeInTheDocument()
  })

  it("treats a null registration_count as zero", () => {
    render(<UpcomingEventRow event={event({ capacity: null, registration_count: null })} />)
    expect(screen.getByText("0 Volunteers")).toBeInTheDocument()
  })

  it("links Manage Event to the event's own staff page", () => {
    render(<UpcomingEventRow event={event()} />)
    expect(screen.getByRole("link", { name: "Manage Event" })).toHaveAttribute("href", "/admin/events/e1")
  })
})
