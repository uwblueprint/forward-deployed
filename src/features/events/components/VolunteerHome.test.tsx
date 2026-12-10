import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { NOW, testEvent } from "./testEvent"
import { DiscoverEventCard, ImpactCard, RegisteredEventList } from "./VolunteerHome"

describe("RegisteredEventList", () => {
  it("links each title to its event and the location to a map", () => {
    render(
      <RegisteredEventList
        label="Your upcoming events"
        events={[
          testEvent({ id: "e1", title: "Food drive", location: "12 King St, Waterloo" }),
          testEvent({ id: "e2", title: "Park cleanup", location: null }),
        ]}
      />
    )

    const rows = within(screen.getByRole("list", { name: "Your upcoming events" })).getAllByRole("listitem")
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole("link", { name: "Food drive" })).toHaveAttribute("href", "/events/e1")
    expect(within(rows[0]).getByRole("link", { name: "Open 12 King St, Waterloo in Google Maps (opens in a new tab)" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=12%20King%20St%2C%20Waterloo"
    )
    expect(within(rows[1]).getByText("Location to be announced")).toBeInTheDocument()
    expect(within(rows[1]).queryByRole("link", { name: /in Google Maps/ })).not.toBeInTheDocument()
  })

  it("marks sign-ups still waiting for staff or turned down, and names the host", () => {
    render(
      <RegisteredEventList
        label="Your upcoming events"
        events={[
          testEvent({ id: "e1", title: "Gala", requires_approval: true, host_name: "Arts Council" }),
          testEvent({ id: "e2", title: "Fair" }),
          testEvent({ id: "e3", title: "Food drive" }),
        ]}
        pendingEventIds={["e1"]}
        rejectedEventIds={["e2"]}
        now={NOW}
      />
    )

    const rows = within(screen.getByRole("list", { name: "Your upcoming events" })).getAllByRole("listitem")
    expect(within(rows[0]).getByText("In review")).toBeInTheDocument()
    expect(within(rows[0]).getByText("Arts Council")).toBeInTheDocument()
    expect(within(rows[1]).getByText("Not accepted")).toBeInTheDocument()
    // A spot they hold needs no chip here.
    expect(within(rows[2]).queryByText(/Registered|In review|Not accepted/)).not.toBeInTheDocument()
  })
})

describe("ImpactCard", () => {
  it("shows hours to one decimal and the completed count", () => {
    render(<ImpactCard name="Ada Lovelace" email="ada@example.com" hours={2.25} eventsCompleted={3} />)

    expect(screen.getByText("Volunteer hours").nextElementSibling).toHaveTextContent("2.3")
    expect(screen.getByText("Events completed").nextElementSibling).toHaveTextContent("3")
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/profile")
  })

  it("shows the volunteer's photo in a circle and their bio", () => {
    const { container } = render(
      <ImpactCard
        name="Ada Lovelace"
        email="ada@example.com"
        hours={0}
        eventsCompleted={0}
        avatarSrc="https://example.org/ada.png"
        bio="Counting on computing."
      />
    )

    expect(screen.getByText("Counting on computing.")).toBeInTheDocument()
    expect(container.querySelector('[data-slot="initials-avatar"]')).toBeInTheDocument()
  })
})

describe("DiscoverEventCard", () => {
  it("shows the spots left, and no chip without a capacity", () => {
    const { rerender } = render(
      <DiscoverEventCard event={testEvent({ id: "e1", capacity: 10, registration_count: 9 })} now={NOW} />
    )
    expect(screen.getByRole("link", { name: "Community Food Pantry Sort" })).toHaveAttribute("href", "/events/e1")
    expect(screen.getByText("1 spot")).toBeInTheDocument()

    rerender(<DiscoverEventCard event={testEvent({ id: "e1", capacity: null })} now={NOW} />)
    expect(screen.queryByText(/spot/i)).not.toBeInTheDocument()
  })

  it("shows no spots chip on a full event", () => {
    render(<DiscoverEventCard event={testEvent({ capacity: 7 })} now={NOW} />)

    expect(screen.queryByText(/spot/i)).not.toBeInTheDocument()
  })
})
