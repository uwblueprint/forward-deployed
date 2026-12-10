import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock("../api/actions", () => ({}))

import { MOCK_VOLUNTEERS } from "@/lib/adapters/mock"

import type { ApplicationReview, ApplicationSummary } from "../api/applicationReview"
import { ApplicationDetail } from "./ApplicationDetail"

const NOW = Date.parse("2026-11-20T15:00:00.000Z")

const review: ApplicationReview = {
  id: "a1",
  status: "pending",
  submittedAt: "2026-11-10T12:00:00Z",
  reviewedAt: null,
  reviewer: null,
  applicantMessage: null,
  isOwn: false,
  isLatest: true,
  latestApplicationId: null,
  answers: [{ questionId: "q1", question: "Why us?", fieldType: "textarea", answer: "To help" }],
  hasResume: true,
  canManageNote: false,
  note: null,
  volunteer: {
    ...MOCK_VOLUNTEERS[0],
    id: "v1",
    phone: "555-0100",
    location: "Waterloo, ON",
    skills: ["Cooking"],
    availability: [{ weekday: "monday", shift: "morning" }],
    user: { first_name: "Ana", last_name: "Doe", email: "ana@example.com" },
  },
  otherApplications: [],
}

const queue: ApplicationSummary[] = [
  {
    id: "a1",
    status: "pending",
    submittedAt: review.submittedAt,
    reviewedAt: null,
    volunteerId: "v1",
    isOwn: false,
    applicant: { first_name: "Ana", last_name: "Doe", email: "ana@example.com" },
  },
  {
    id: "a2",
    status: "pending",
    submittedAt: "2026-11-19T12:00:00Z",
    reviewedAt: null,
    volunteerId: "v2",
    isOwn: false,
    applicant: { first_name: "Bo", last_name: "Lee", email: "bo@example.com" },
  },
]

describe("ApplicationDetail", () => {
  it("shows who applied, their resume and answers, with Accept and Reject", () => {
    render(<ApplicationDetail application={review} applicants={queue} now={NOW} />)

    expect(screen.getByRole("heading", { level: 1, name: "Ana Doe" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "View profile" })).toHaveAttribute("href", "/admin/volunteers/v1")
    expect(screen.getByRole("link", { name: /View resume/ })).toHaveAttribute("href", "/admin/applications/a1/resume")
    expect(screen.getByText("Why us?").nextElementSibling).toHaveTextContent("To help")
  })

  it("lists every applicant beside the application, marking this one", () => {
    render(<ApplicationDetail application={review} applicants={queue} now={NOW} />)
    const list = screen.getByRole("region", { name: "Applicants" })
    expect(within(list).getByRole("link", { name: /Ana Doe/ })).toHaveAttribute("aria-current", "page")
    expect(within(list).getByRole("link", { name: /Bo Lee/ })).toHaveAttribute("href", "/admin/applications/a2")
  })

  it("never offers a decision on the reviewer's own application", () => {
    render(<ApplicationDetail application={{ ...review, isOwn: true, hasResume: false }} />)
    expect(screen.getByText("This is your own application")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Accept" })).not.toBeInTheDocument()
    expect(screen.getByText("No resume was submitted.")).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Applicants" })).not.toBeInTheDocument()
  })
})
