import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { testEvent } from "./testEvent"
import { ApplicationNotice, DiscoverEventCard, ImpactCard, RegisteredEventList } from "./VolunteerHome"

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
    expect(within(rows[0]).getByRole("link", { name: "Open 12 King St, Waterloo in maps" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=12%20King%20St%2C%20Waterloo"
    )
    expect(within(rows[1]).getByText("Location to be announced")).toBeInTheDocument()
    expect(within(rows[1]).queryByRole("link", { name: /in maps/ })).not.toBeInTheDocument()
  })
})

describe("ImpactCard", () => {
  it("shows hours to one decimal and the completed count", () => {
    render(<ImpactCard name="Ada Lovelace" email="ada@example.com" hours={2.25} eventsCompleted={3} />)

    expect(screen.getByText("Volunteer hours").nextElementSibling).toHaveTextContent("2.3")
    expect(screen.getByText("Events completed").nextElementSibling).toHaveTextContent("3")
    expect(screen.getByRole("link", { name: "Profile settings" })).toHaveAttribute("href", "/profile")
  })
})

describe("DiscoverEventCard", () => {
  it("shows the spots left, and no chip without a capacity", () => {
    const { rerender } = render(<DiscoverEventCard event={testEvent({ id: "e1", capacity: 10, registration_count: 9 })} />)
    expect(screen.getByRole("link")).toHaveAttribute("href", "/events/e1")
    expect(screen.getByText("1 Spot")).toBeInTheDocument()

    rerender(<DiscoverEventCard event={testEvent({ id: "e1", capacity: null })} />)
    expect(screen.queryByText(/Spot/)).not.toBeInTheDocument()
  })
})

describe("ApplicationNotice", () => {
  it("renders nothing for an approved volunteer", () => {
    const { container } = render(<ApplicationNotice status="approved" />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    [null, "Finish your application", "Start application"],
    ["pending", "Your application is in review", "View application"],
    ["rejected", "Your application wasn't successful", "See details"],
  ] as const)("for status %s says why and links to the application", (status, title, action) => {
    render(<ApplicationNotice status={status} />)
    const notice = screen.getByRole("region", { name: "Application status" })
    expect(within(notice).getByRole("heading", { name: title })).toBeInTheDocument()
    expect(within(notice).getByRole("link", { name: action })).toHaveAttribute("href", "/volunteers/onboarding")
  })
})
