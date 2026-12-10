import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { EventList } from "./EventList"
import { NOW, testEvent } from "./testEvent"

// The title is the card's link (stretched over the card); the rest of the card is its article.
function card(title: string) {
  return screen.getByRole("link", { name: title }).closest("article") as HTMLElement
}

describe("EventList", () => {
  it("shows each event's name, date, location, category, and spots left", () => {
    render(<EventList events={[testEvent()]} volunteerStatus="approved" filtered={false} now={NOW} />)

    expect(screen.getByRole("link", { name: "Community Food Pantry Sort" })).toHaveAttribute(
      "href",
      "/events/6f1c2c1e-2a4b-4c55-9a1d-1f0e8b7c6d5a"
    )
    const item = card("Community Food Pantry Sort")
    expect(within(item).getByText(/Saturday, Oct 31/)).toBeInTheDocument()
    expect(within(item).getByText(/6:00–8:00 PM EDT/)).toBeInTheDocument()
    expect(within(item).getByText("Eastside Community Hub, 120 Example Street")).toBeInTheDocument()
    expect(within(item).getByText("Food security")).toBeInTheDocument()
    expect(within(item).getByText("33 spots")).toBeInTheDocument()
  })

  it("labels closed, full, and cancelled events instead of spots", () => {
    render(
      <EventList
        events={[
          testEvent({ id: "a", title: "Deadline passed", registration_deadline: "2026-11-01T00:00:00.000Z" }),
          testEvent({ id: "b", title: "Sold out", capacity: 7 }),
          testEvent({ id: "c", title: "Called off", status: "cancelled" }),
          testEvent({ id: "d", title: "No limit", capacity: null }),
        ]}
        volunteerStatus="approved"
        filtered={false}
        now={NOW}
      />
    )

    expect(within(card("Deadline passed")).getByText("Registration closed")).toBeInTheDocument()
    expect(within(card("Sold out")).getByText("Full")).toBeInTheDocument()
    expect(within(card("Called off")).getByText("Cancelled")).toBeInTheDocument()
    expect(within(card("No limit")).getByText("Open")).toBeInTheDocument()
  })

  it("marks open events not eligible for a pending volunteer and says why", () => {
    render(<EventList events={[testEvent()]} volunteerStatus="pending" filtered={false} now={NOW} />)

    expect(within(card("Community Food Pantry Sort")).getByText("Not eligible")).toBeInTheDocument()
    expect(screen.getByText(/application is still under review/)).toBeInTheDocument()
  })

  it("offers a rejected volunteer Apply Again beside the notice", () => {
    render(<EventList events={[testEvent()]} volunteerStatus="rejected" filtered={false} now={NOW} />)

    expect(screen.getByText("Only approved volunteers can register for events.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Apply Again" })).toHaveAttribute("href", "/volunteers/onboarding?reapply=1")
  })

  it("shows no notice to an approved volunteer", () => {
    render(<EventList events={[testEvent()]} volunteerStatus="approved" filtered={false} now={NOW} />)

    expect(screen.queryByRole("link", { name: /apply|application/i })).not.toBeInTheDocument()
  })

  it("shows the empty state, with filter advice when filtered", () => {
    const { rerender } = render(<EventList events={[]} volunteerStatus="approved" filtered={false} now={NOW} />)
    expect(screen.getByText("No events found")).toBeInTheDocument()
    expect(screen.getByText("Check back soon for new events.")).toBeInTheDocument()

    rerender(<EventList events={[]} volunteerStatus="approved" filtered now={NOW} />)
    expect(screen.getByText("Try a different search or clear your filters.")).toBeInTheDocument()
  })

  it("greys a completed event and says Attended or Completed", () => {
    render(
      <EventList
        events={[
          testEvent({ id: "a", title: "Went", status: "completed" }),
          testEvent({ id: "b", title: "Missed", status: "completed" }),
        ]}
        volunteerStatus="approved"
        filtered={false}
        now={NOW}
        registeredEventIds={["a", "b"]}
        attendedEventIds={["a"]}
      />
    )

    expect(within(card("Went")).getByText("Attended")).toBeInTheDocument()
    expect(within(card("Missed")).getByText("Completed")).toBeInTheDocument()
  })

  it("marks the events the volunteer registered for", () => {
    render(
      <EventList
        events={[testEvent({ id: "a", title: "Signed up" }), testEvent({ id: "b", title: "Not yet" })]}
        volunteerStatus="approved"
        filtered={false}
        now={NOW}
        registeredEventIds={["a"]}
      />
    )

    expect(within(card("Signed up")).getByText("Registered")).toBeInTheDocument()
    expect(within(card("Not yet")).getByText("33 spots")).toBeInTheDocument()
  })
})
