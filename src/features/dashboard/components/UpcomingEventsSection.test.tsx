import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { UpcomingEventsSection } from "./UpcomingEventsSection"
import type { UpcomingEvent } from "../api/upcomingEvents"

function event(overrides: Partial<UpcomingEvent> = {}): UpcomingEvent {
  return {
    id: "e1",
    title: "Riverfront Cleanup",
    starts_at: "2026-02-01T23:00:00.000Z",
    ends_at: "2026-02-02T01:00:00.000Z",
    location: "Eastside Community Hub",
    capacity: 10,
    registration_count: 8,
    cover_image_path: null,
    ...overrides,
  }
}

describe("UpcomingEventsSection", () => {
  it("renders the heading and an All Events link", () => {
    render(<UpcomingEventsSection events={[]} page={1} pageSize={5} totalCount={0} />)
    expect(screen.getByRole("heading", { name: "Upcoming Events" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /All Events/ })).toHaveAttribute("href", "/admin/events")
  })

  it("shows a message and no event rows when there are none", () => {
    render(<UpcomingEventsSection events={[]} page={1} pageSize={5} totalCount={0} />)
    expect(screen.getByText("No upcoming events.")).toBeInTheDocument()
  })

  it("groups consecutive same-day events under one heading, and separates a different day", () => {
    const sameDay1 = event({ id: "e1", title: "Morning Shift", starts_at: "2026-02-01T13:00:00.000Z" })
    const sameDay2 = event({ id: "e2", title: "Afternoon Shift", starts_at: "2026-02-01T20:00:00.000Z" })
    const otherDay = event({ id: "e3", title: "Next Week Event", starts_at: "2026-02-08T13:00:00.000Z" })

    render(<UpcomingEventsSection events={[sameDay1, sameDay2, otherDay]} page={1} pageSize={5} totalCount={3} />)

    // Figma day headings: month and ordinal day, on the organization's clock.
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "February 1st",
      "February 8th",
    ])
    expect(screen.getByText("Morning Shift")).toBeInTheDocument()
    expect(screen.getByText("Afternoon Shift")).toBeInTheDocument()
    expect(screen.getByText("Next Week Event")).toBeInTheDocument()
  })

  describe("pagination", () => {
    it("hides the pagination nav entirely when there is only one page", () => {
      render(<UpcomingEventsSection events={[event()]} page={1} pageSize={5} totalCount={1} />)
      expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull()
    })

    it("shows Page X of Y and disables Previous on the first page", () => {
      render(<UpcomingEventsSection events={[event()]} page={1} pageSize={1} totalCount={3} />)
      expect(screen.getByText("Page 1 of 3")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /Previous/ })).toBeDisabled()
      expect(screen.getByRole("link", { name: /Next/ })).toHaveAttribute("href", "/admin/dashboard?page=2")
    })

    it("links every page number and marks the current one", () => {
      render(<UpcomingEventsSection events={[event()]} page={2} pageSize={1} totalCount={3} />)
      expect(screen.getByRole("link", { name: "Page 1" })).toHaveAttribute("href", "/admin/dashboard?page=1")
      expect(screen.getByRole("link", { name: "Page 3" })).toHaveAttribute("href", "/admin/dashboard?page=3")
      expect(screen.getByRole("link", { name: "Page 2" })).toHaveAttribute("aria-current", "page")
    })

    it("disables Next on the last page", () => {
      render(<UpcomingEventsSection events={[event()]} page={3} pageSize={1} totalCount={3} />)
      expect(screen.getByText("Page 3 of 3")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled()
      expect(screen.getByRole("link", { name: /Previous/ })).toHaveAttribute("href", "/admin/dashboard?page=2")
    })

    it("shows the nav and links Previous back to the last real page when page is past the end", () => {
      // 3 events, pageSize 5 -> 1 real page, but the URL asked for page 5.
      render(<UpcomingEventsSection events={[]} page={5} pageSize={5} totalCount={3} />)
      expect(screen.getByRole("navigation", { name: "Pagination" })).toBeInTheDocument()
      expect(screen.getByText("Page 5 of 1")).toBeInTheDocument()
      expect(screen.getByRole("link", { name: /Previous/ })).toHaveAttribute("href", "/admin/dashboard?page=1")
      expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled()
    })
  })
})
