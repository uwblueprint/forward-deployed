import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { EventResources, EventSeriesSummary } from "../api/eventResources"
import { EventResourcesPanel, EventSeriesLinks, seriesPattern } from "./EventResourcesPanel"

const event = { id: "e1", waiver_path: "org-1/waiver.pdf", additional_directions: "Use the side door.\nRing twice." }
const resources: EventResources = {
  roles: [
    { id: "role-1", name: "Setup", spots: 2, filled: 2 },
    { id: "role-2", name: "Greeter", spots: 4, filled: 1 },
    { id: "role-3", name: "Runner", spots: null, filled: 3 },
  ],
  documents: [{ id: "doc-1", title: "Parking map", extension: "pdf", fileSize: 2048 }],
  series: null,
}

describe("EventResourcesPanel", () => {
  it("shows how full each role is, in words", () => {
    render(<EventResourcesPanel event={event} resources={resources} />)
    expect(screen.getByRole("heading", { name: "Roles" })).toBeInTheDocument()
    expect(screen.getByText("Full, 2/2 filled")).toBeInTheDocument()
    expect(screen.getByText("1/4 filled")).toBeInTheDocument()
    expect(screen.getByText("3 signed up")).toBeInTheDocument()
  })

  it("links the waiver and documents through staff file links, and shows the directions", () => {
    render(<EventResourcesPanel event={event} resources={resources} />)
    expect(screen.getByRole("link", { name: "Waiver, PDF · volunteers sign this (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/events/e1/waiver"
    )
    expect(screen.getByRole("link", { name: "Parking map, PDF · 2 KB (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/events/e1/documents/doc-1"
    )
    expect(screen.getByRole("heading", { name: "Directions" })).toBeInTheDocument()
    expect(screen.getByText(/Use the side door/)).toBeInTheDocument()
  })

  it("leaves out what the event doesn't have", () => {
    render(
      <EventResourcesPanel
        event={{ id: "e1", waiver_path: null, additional_directions: null }}
        resources={{ roles: [], documents: [], series: null }}
      />
    )
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("says so when they couldn't be loaded, still linking the waiver", () => {
    render(<EventResourcesPanel event={event} resources={null} />)
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this event's roles and documents")
    expect(screen.getByRole("link", { name: /^Waiver/ })).toBeInTheDocument()
  })
})

describe("EventSeriesLinks", () => {
  const series: EventSeriesSummary = {
    frequency: "weekly",
    untilDate: "2027-01-24",
    occurrenceCount: null,
    position: 2,
    total: 3,
    previous: { id: "e0", starts_at: "2026-11-14T15:00:00Z", ends_at: "2026-11-14T17:00:00Z" },
    next: { id: "e2", starts_at: "2026-11-28T15:00:00Z", ends_at: "2026-11-28T17:00:00Z" },
  } as EventSeriesSummary

  it("describes the pattern", () => {
    expect(seriesPattern(series)).toBe("Repeats weekly until Jan 24, 2027")
    expect(seriesPattern({ ...series, untilDate: null, occurrenceCount: 8 })).toBe("Repeats weekly, 8 times")
    expect(seriesPattern({ frequency: "biweekly", untilDate: null, occurrenceCount: null })).toBe("Repeats every 2 weeks")
  })

  it("says which date this is and links the dates either side", () => {
    render(<EventSeriesLinks series={series} />)
    expect(screen.getByText(/Repeats weekly until/)).toHaveTextContent("Repeats weekly until Jan 24, 2027 · 2 of 3")
    expect(screen.getByRole("link", { name: "Previous date, Saturday, Nov 14" })).toHaveAttribute("href", "/admin/events/e0")
    expect(screen.getByRole("link", { name: "Next date, Saturday, Nov 28" })).toHaveAttribute("href", "/admin/events/e2")
  })

  it("has no links at the ends of a one-date series", () => {
    render(<EventSeriesLinks series={{ ...series, position: 1, total: 1, previous: null, next: null }} />)
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument()
  })
})
