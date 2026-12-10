import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { ApplicationSummary } from "../api/applicationReview"
import { ApplicationsOverview, monthlyReviewProgress } from "./ApplicationsOverview"

// Dec 10, 2026, 10:00 in Waterloo.
const NOW = Date.parse("2026-12-10T15:00:00Z")

function application(status: ApplicationSummary["status"], submittedAt: string): ApplicationSummary {
  return {
    id: `${status}-${submittedAt}`,
    status,
    submittedAt,
    reviewedAt: null,
    volunteerId: "v",
    isOwn: false,
    applicant: { first_name: "A", last_name: "B", email: "a@b.c" },
  }
}

const applications = [
  application("approved", "2026-12-02T12:00:00Z"),
  application("rejected", "2026-12-05T12:00:00Z"),
  application("pending", "2026-12-08T12:00:00Z"),
  // Nov 30 at 8 pm in Waterloo, though Dec 1 in UTC: last month.
  application("approved", "2026-12-01T01:00:00Z"),
  application("pending", "2026-11-20T12:00:00Z"),
]

describe("monthlyReviewProgress", () => {
  it("counts this month's applications that have a decision, in the organization's time zone", () => {
    expect(monthlyReviewProgress(applications, NOW)).toEqual({ decided: 2, total: 3 })
  })

  it("is 0/0 when nothing came in this month", () => {
    expect(monthlyReviewProgress([application("pending", "2026-10-01T12:00:00Z")], NOW)).toEqual({ decided: 0, total: 0 })
  })
})

describe("ApplicationsOverview", () => {
  it("shows Reviewed as decided out of this month's applications, and New as every one waiting", () => {
    render(<ApplicationsOverview applications={applications} now={NOW} />)

    const reviewed = screen.getByRole("link", { name: "Reviewed this month: 2 of 3 applications. Review" })
    expect(reviewed).toHaveAttribute("href", "/admin/applications")
    expect(reviewed).toHaveTextContent("2/3")
    expect(reviewed).toHaveTextContent("This month")
    expect(screen.getByRole("link", { name: "New: 2. Review" })).toHaveAttribute("href", "/admin/applications?status=pending")
  })
})
