import { render, screen } from "@testing-library/react"
import confetti from "canvas-confetti"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { ApplicationStatus } from "../api/applicationStatus"
import { ApplicationStatusScreen } from "./ApplicationStatusScreen"

// jsdom has no real canvas 2D context, which canvas-confetti needs - not
// something this component's own behavior depends on, so it's mocked out
// the same way the wizard test mocks the Supabase/router boundary.
vi.mock("canvas-confetti", () => ({ default: vi.fn() }))

const base: ApplicationStatus = {
  id: "a1",
  status: "pending",
  applicantMessage: null,
  submittedAt: "2026-10-02T12:00:00Z",
}

beforeEach(() => {
  localStorage.clear()
  vi.mocked(confetti).mockClear()
})

describe("ApplicationStatusScreen", () => {
  it("shows the pending state with the submitted date as day-month-year", () => {
    render(<ApplicationStatusScreen status={base} />)

    expect(screen.getByText("Your Application is in Review")).toBeInTheDocument()
    expect(screen.getByText("You submitted on").nextElementSibling).toHaveTextContent("02-10-2026")
  })

  it("shows the organization's estimated review time, and leaves it out until one is set", () => {
    const { rerender } = render(<ApplicationStatusScreen status={base} estimatedReviewTime="1-2 weeks" />)
    expect(screen.getByText("Estimated review time").nextElementSibling).toHaveTextContent("1-2 weeks")

    rerender(<ApplicationStatusScreen status={base} />)
    expect(screen.queryByText("Estimated review time")).not.toBeInTheDocument()
    expect(screen.queryByText("3-10 days")).not.toBeInTheDocument()
  })

  it("shows the organization's photo in black and white when it has one", () => {
    const { container } = render(
      <ApplicationStatusScreen status={{ ...base, status: "approved" }} imageUrl="https://example.org/team.jpg" />
    )

    const photo = container.querySelector("img[src='https://example.org/team.jpg']")
    expect(photo).toHaveClass("grayscale")
    // Decorative: the outcome is in the text beside it.
    expect(photo).toHaveAttribute("alt", "")
  })

  it("says where the decision email will go, linking the applicant's address", () => {
    const { rerender } = render(<ApplicationStatusScreen status={base} email="flora@example.org" />)

    expect(screen.getByText(/Expect an email soon to/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "flora@example.org" })).toHaveAttribute("href", "mailto:flora@example.org")

    rerender(<ApplicationStatusScreen status={base} />)
    expect(screen.getByText(/We'll email you once a decision is made\./)).toBeInTheDocument()
  })

  it("shows the approved state with a link to the dashboard", () => {
    render(<ApplicationStatusScreen status={{ ...base, status: "approved" }} />)

    expect(screen.getByText("You're in!")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Go to Dashboard" })).toHaveAttribute("href", "/dashboard")
  })

  it("names the organization the volunteer joined, or leaves the name out", () => {
    const { rerender } = render(
      <ApplicationStatusScreen status={{ ...base, status: "approved" }} organizationName="Cleveview Collective" />
    )
    expect(screen.getByText("Volunteer for your first event with Cleveview Collective.")).toBeInTheDocument()

    rerender(<ApplicationStatusScreen status={{ ...base, status: "approved" }} />)
    expect(screen.getByText("Volunteer for your first event.")).toBeInTheDocument()
    expect(screen.queryByText(/Blueprint/)).not.toBeInTheDocument()
  })

  it("celebrates each outcome once, not on every visit", () => {
    const { unmount } = render(<ApplicationStatusScreen status={base} />)
    expect(confetti).toHaveBeenCalledTimes(1)
    unmount()

    render(<ApplicationStatusScreen status={base} />)
    expect(confetti).toHaveBeenCalledTimes(1)
  })

  it("celebrates the approval even after the review was celebrated", () => {
    const { unmount } = render(<ApplicationStatusScreen status={base} />)
    unmount()
    render(<ApplicationStatusScreen status={{ ...base, status: "approved" }} />)

    expect(confetti).toHaveBeenCalledTimes(2)
  })

  it("does not celebrate a rejection", () => {
    render(<ApplicationStatusScreen status={{ ...base, status: "rejected" }} />)

    expect(confetti).not.toHaveBeenCalled()
  })

  it("shows the rejected state with the applicant message", () => {
    render(<ApplicationStatusScreen status={{ ...base, status: "rejected", applicantMessage: "Not this season" }} />)

    expect(screen.getByText("Your Application Wasn't Successful")).toBeInTheDocument()
    expect(screen.getByText("Not this season")).toBeInTheDocument()
  })

  it("omits the message paragraph when a rejection has none", () => {
    render(<ApplicationStatusScreen status={{ ...base, status: "rejected", applicantMessage: null }} />)

    expect(screen.getByText("Your Application Wasn't Successful")).toBeInTheDocument()
  })

  it("offers a rejected volunteer a way to apply again", () => {
    render(<ApplicationStatusScreen status={{ ...base, status: "rejected" }} />)

    expect(screen.getByRole("link", { name: "Apply Again" })).toHaveAttribute("href", "/volunteers/onboarding?reapply=1")
  })

  it("doesn't offer applying again while an application is pending or approved", () => {
    const { rerender } = render(<ApplicationStatusScreen status={base} />)
    expect(screen.queryByRole("link", { name: "Apply Again" })).not.toBeInTheDocument()

    rerender(<ApplicationStatusScreen status={{ ...base, status: "approved" }} />)
    expect(screen.queryByRole("link", { name: "Apply Again" })).not.toBeInTheDocument()
  })

  it("points Contact Us at the organization's address, and leaves it out when there is none", () => {
    const { rerender } = render(<ApplicationStatusScreen status={base} contactEmail="hello@example.org" />)
    expect(screen.getByRole("link", { name: "Contact Us" })).toHaveAttribute("href", "mailto:hello@example.org")

    rerender(<ApplicationStatusScreen status={base} />)
    expect(screen.queryByRole("link", { name: "Contact Us" })).not.toBeInTheDocument()
  })
})
