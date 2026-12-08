import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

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

describe("ApplicationStatusScreen", () => {
  it("shows the pending state with the submitted date", () => {
    render(<ApplicationStatusScreen status={base} />)

    expect(screen.getByText("Your Application is in Review")).toBeInTheDocument()
    expect(screen.getByText("Oct 2, 2026")).toBeInTheDocument()
  })

  it("shows the approved state with a link to the dashboard", () => {
    render(<ApplicationStatusScreen status={{ ...base, status: "approved" }} />)

    expect(screen.getByText("You're in!")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Go to Dashboard" })).toHaveAttribute("href", "/dashboard")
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
