import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { RegisteredEvents } from "./RegisteredEvents"
import { NOW, testEvent } from "./testEvent"

const none = { upcoming: [], completed: [], cancelled: [], attendedEventIds: [], now: NOW }

describe("RegisteredEvents", () => {
  it("groups upcoming, completed and cancelled registrations", () => {
    render(
      <RegisteredEvents
        {...none}
        upcoming={[
          testEvent({ id: "soon", title: "Food drive" }),
          // Over, but staff haven't marked it completed yet.
          testEvent({ id: "ended", title: "Park cleanup", starts_at: "2026-11-01T14:00:00.000Z", ends_at: "2026-11-01T16:00:00.000Z" }),
        ]}
        completed={[testEvent({ id: "done", title: "Book fair", status: "completed" })]}
        cancelled={[
          testEvent({ id: "off", title: "Called off", status: "cancelled" }),
          testEvent({ id: "mine", title: "Gave up" }),
        ]}
        attendedEventIds={["done"]}
      />
    )

    const upcoming = screen.getByRole("list", { name: "Upcoming events" })
    expect(within(upcoming).getByRole("link", { name: "Food drive" })).toBeInTheDocument()
    expect(within(upcoming).getByText("Registered")).toBeInTheDocument()

    const completed = screen.getByRole("list", { name: "Completed events" })
    // Newest first; each card also has a map link for its location.
    const titles = within(completed)
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter(Boolean)
    expect(titles).toEqual(["Book fair", "Park cleanup"])
    expect(within(completed).getByText("Attended")).toBeInTheDocument()
    expect(within(completed).getByText("Completed")).toBeInTheDocument()

    const cancelled = screen.getByRole("list", { name: "Cancelled events" })
    expect(within(cancelled).getByText("Cancelled")).toBeInTheDocument()
    expect(within(cancelled).getByText("Registration cancelled")).toBeInTheDocument()
  })

  it("points to Discover when there are no registrations", () => {
    render(<RegisteredEvents {...none} discoverHref="/events?view=calendar" />)

    expect(screen.getByText("No registrations yet")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Find events" })).toHaveAttribute("href", "/events?view=calendar")
  })

  it("says there is nothing upcoming but still lists the past", () => {
    render(<RegisteredEvents {...none} completed={[testEvent({ id: "done", status: "completed" })]} />)

    expect(screen.getByText("No upcoming events")).toBeInTheDocument()
    expect(screen.getByRole("list", { name: "Completed events" })).toBeInTheDocument()
  })

  it("keeps sign-ups waiting for staff, or turned down, under upcoming with their state", () => {
    render(
      <RegisteredEvents
        {...none}
        upcoming={[
          testEvent({ id: "review", title: "Gala", requires_approval: true }),
          testEvent({ id: "wait", title: "Run", capacity: 7, waitlist_enabled: true }),
          testEvent({ id: "no", title: "Fair" }),
          // Over and never accepted: not a completed event of theirs.
          testEvent({ id: "past", title: "Old", starts_at: "2026-11-01T14:00:00.000Z", ends_at: "2026-11-01T16:00:00.000Z" }),
        ]}
        pendingEventIds={["review", "wait", "past"]}
        rejectedEventIds={["no"]}
      />
    )

    const upcoming = screen.getByRole("list", { name: "Upcoming events" })
    expect(within(upcoming).getByText("In review")).toBeInTheDocument()
    expect(within(upcoming).getByText("On waitlist")).toBeInTheDocument()
    expect(within(upcoming).getByText("Not accepted")).toBeInTheDocument()
    expect(screen.queryByRole("list", { name: "Completed events" })).not.toBeInTheDocument()
  })
})
