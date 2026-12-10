import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
vi.mock("../api/actions", () => ({ addApplicationNoteAction: vi.fn(), deleteApplicationNoteAction: vi.fn() }))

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
  resumeFile: null,
  signedWaivers: [],
  canManageNote: false,
  note: null,
  notes: [],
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
    // Submitted before the file's own name and size were kept.
    expect(screen.getByRole("link", { name: "Resume, PDF (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/applications/a1/resume"
    )
    expect(screen.getByText("Why us?").nextElementSibling).toHaveTextContent("To help")
    expect(screen.getByText("No signed waiver.")).toBeInTheDocument()
    // Managers never see internal notes.
    expect(screen.queryByRole("textbox", { name: "New internal note" })).not.toBeInTheDocument()
  })

  it("shows the resume's own name and size, the signed waivers, and each question's helper text", () => {
    render(
      <ApplicationDetail
        application={{
          ...review,
          resumeFile: { name: "myresume.pdf", size: 2.4 * 1024 * 1024 },
          answers: [{ ...review.answers[0], description: "This will not affect your application." }],
          signedWaivers: [
            {
              id: "w1",
              fileName: "agreement.pdf",
              fileSize: 30 * 1024,
              uploadedAt: "2026-11-09T12:00:00Z",
              eventTitle: null,
              isImage: false,
            },
            {
              id: "w2",
              fileName: "photo.jpg",
              fileSize: 1024 * 1024,
              uploadedAt: "2026-11-12T12:00:00Z",
              eventTitle: "Food drive",
              isImage: true,
            },
          ],
        }}
      />
    )

    expect(screen.getByRole("link", { name: "myresume.pdf, PDF · 2.4 MB (opens in a new tab)" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "agreement.pdf, PDF · 30 KB (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/volunteers/v1/waivers/w1"
    )
    expect(screen.getByRole("link", { name: "photo.jpg, Image · 1.0 MB (opens in a new tab)" })).toBeInTheDocument()
    expect(screen.getByText("Signed Nov 12, 2026 for Food drive")).toBeInTheDocument()
    expect(screen.getByText("This will not affect your application.")).toBeInTheDocument()
  })

  it("shows admins the internal notes thread, newest first, with a box to add one", () => {
    render(
      <ApplicationDetail
        application={{
          ...review,
          canManageNote: true,
          notes: [
            {
              id: "n2",
              body: "Called their reference",
              createdAt: "2026-11-12T20:40:00Z",
              authorName: "Amy Wang",
              isOwn: true,
              legacy: false,
            },
            {
              id: "legacy-a1",
              body: "Great interview",
              createdAt: "2026-11-11T15:00:00Z",
              authorName: "Bo Lee",
              isOwn: false,
              legacy: true,
            },
          ],
        }}
      />
    )

    expect(screen.getByRole("textbox", { name: "New internal note" })).toBeInTheDocument()
    const notes = within(screen.getByRole("list", { name: "Internal notes, newest first" })).getAllByRole("listitem")
    expect(notes[0]).toHaveTextContent("Amy WangNov 12, 2026, 3:40 pmCalled their reference")
    expect(notes[1]).toHaveTextContent("Great interview")
    // Only the viewer's own note can be deleted; the old single note never can.
    // \s: Intl puts a narrow no-break space before "pm".
    expect(within(notes[0]).getByRole("button", { name: /^Delete your note from Nov 12, 2026, 3:40\spm$/ })).toBeInTheDocument()
    expect(within(notes[1]).queryByRole("button")).not.toBeInTheDocument()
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
