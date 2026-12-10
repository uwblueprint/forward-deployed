import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EventsTabs } from "./EventsTabs"

const mockReplace = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mockReplace }) }))

describe("EventsTabs", () => {
  it("shows the Discover count and keeps the chosen tab in the URL", async () => {
    const user = userEvent.setup()
    render(
      <EventsTabs
        tab="discover"
        discoverCount={12}
        hrefs={{ discover: "/events", registered: "/events?tab=registered" }}
        discover={<p>Event grid</p>}
        registered={<p>My registrations</p>}
      />
    )

    expect(screen.getByRole("tab", { name: /Discover Events/ })).toHaveTextContent("12")
    expect(screen.getByText("Event grid")).toBeVisible()

    await user.click(screen.getByRole("tab", { name: "Your Registered Events" }))

    expect(screen.getByRole("tab", { name: "Your Registered Events" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("My registrations")).toBeInTheDocument()
    expect(mockReplace).toHaveBeenCalledWith("/events?tab=registered", { scroll: false })
  })

  it("opens on the tab the URL names", () => {
    render(
      <EventsTabs
        tab="registered"
        discoverCount={0}
        hrefs={{ discover: "/events", registered: "/events?tab=registered" }}
        discover={<p>Event grid</p>}
        registered={<p>My registrations</p>}
      />
    )

    expect(screen.getByRole("tab", { name: "Your Registered Events" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("My registrations")).toBeInTheDocument()
  })
})
