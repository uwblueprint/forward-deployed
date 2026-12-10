import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { VolunteerDetails } from "../api/volunteerDetails"

const { refresh, mockUpdateVolunteerProfileAction, mockUpdateUserNameAction } = vi.hoisted(() => ({
  refresh: vi.fn(),
  mockUpdateVolunteerProfileAction: vi.fn(),
  mockUpdateUserNameAction: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
const { mockAddNote, mockDeleteNote } = vi.hoisted(() => ({ mockAddNote: vi.fn(), mockDeleteNote: vi.fn() }))

vi.mock("../api/actions", () => ({
  updateVolunteerProfileAction: mockUpdateVolunteerProfileAction,
  updateUserNameAction: mockUpdateUserNameAction,
  addVolunteerApplicationNoteAction: mockAddNote,
  deleteVolunteerApplicationNoteAction: mockDeleteNote,
}))

import { VolunteerProfile } from "./VolunteerProfile"

const details: VolunteerDetails = {
  volunteer: {
    id: "v1",
    user_id: "u1",
    organization_id: "o1",
    status: "rejected",
    date_of_birth: "1990-02-02",
    phone: "555-123-4567",
    location: "Waterloo, ON",
    availability: [
      { weekday: "monday", shift: "evening" },
      { weekday: "saturday", shift: "evening" },
    ],
    skills: ["Cooking", "Driving"],
    emergency_contact_name: "Jamie Lee",
    emergency_contact_phone: "555-987-6543",
    emergency_contact_relationship: "Sibling",
    consent_accepted_at: "2026-10-01T12:00:00Z",
    avatar_path: null,
    bio: null,
    notification_preferences: {},
    created_at: "2026-10-01T12:00:00Z",
    updated_at: "2026-10-01T12:00:00Z",
  },
  user: { id: "u1", first_name: "Sam", last_name: "Lee", email: "sam@example.com" },
  latestApplication: {
    id: "a1",
    status: "rejected",
    applicantMessage: "Not this season",
    submittedAt: "2026-10-02T12:00:00Z",
    reviewedAt: "2026-10-03T12:00:00Z",
    hasResume: true,
    resumeFile: null,
    answers: [
      {
        questionId: "q1",
        question: "Why do you want to volunteer with us?",
        fieldType: "textarea",
        answer: "To help out",
        description: "This will not affect your application.",
      },
      { questionId: "q2", question: "Do you drive?", fieldType: "checkbox", answer: true },
    ],
  },
  events: [
    {
      registrationId: "r1",
      registrationStatus: "registered",
      attendance: "attended",
      // Staff credited less than the event's three and a half hours.
      hours: 3,
      event: {
        id: "e1",
        title: "Park cleanup",
        starts_at: "2026-09-12T14:00:00Z",
        ends_at: "2026-09-12T17:30:00Z",
        status: "completed",
      },
    },
    {
      registrationId: "r2",
      registrationStatus: "cancelled",
      attendance: null,
      hours: 0,
      event: {
        id: "e2",
        title: "Community dinner",
        starts_at: "2026-08-01T22:00:00Z",
        ends_at: "2026-08-02T01:00:00Z",
        status: "cancelled",
      },
    },
  ],
  eventsAttended: 1,
  hours: 3,
  lastActive: "2026-09-12T14:00:00Z",
  signedWaivers: [
    {
      id: "w1",
      fileName: "agreement.pdf",
      fileSize: 2.4 * 1024 * 1024,
      uploadedAt: "2026-10-02T12:00:00Z",
      eventTitle: null,
      isImage: false,
    },
  ],
  canManageNotes: false,
  notes: [],
  skillOptions: ["Cooking", "Driving", "First aid"],
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe("VolunteerProfile", () => {
  it("shows the profile and event history on the Profile tab", () => {
    render(<VolunteerProfile details={details} canRename={false} />)

    expect(screen.getByRole("heading", { level: 1, name: "Sam Lee" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Profile" })).toHaveAttribute("aria-selected", "true")
    const row = (label: string) => screen.getByText(label).nextElementSibling?.textContent
    expect(row("Email")).toBe("sam@example.com")
    expect(row("Phone")).toBe("555-123-4567")
    expect(row("Status")).toBe("Rejected")
    expect(row("Last Active")).toBe("Sep 12, 2026")
    expect(row("Date of birth")).toBe("Feb 2, 1990")
    expect(row("Total hours")).toBe("3 hours")
    expect(screen.getByText("Jamie Lee (Sibling) · 555-987-6543")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Monday evening" })).toHaveAttribute("title", "Available")
    expect(screen.getByRole("button", { name: "Saturday evening" })).toHaveAttribute("title", "Available")
    expect(screen.getByRole("button", { name: "Monday morning" })).toHaveAttribute("title", "Not available")

    // The resume opens through the review page's signed link, in a new tab; one submitted
    // before its own name was kept reads "Resume · PDF".
    const resume = screen.getByRole("link", { name: "Resume, PDF (opens in a new tab)" })
    expect(resume).toHaveAttribute("href", "/admin/applications/a1/resume")
    expect(resume).toHaveAttribute("target", "_blank")
    // So does each signed waiver.
    expect(screen.getByRole("link", { name: "agreement.pdf, PDF · 2.4 MB (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/volunteers/v1/waivers/w1"
    )
    expect(screen.getByText("Signed Oct 2, 2026")).toBeInTheDocument()

    expect(screen.getByText("1 event attended · 3 hours")).toBeInTheDocument()
    const eventTable = screen.getByRole("table", { name: "" }) // only the event history table has a <table>
    const rows = within(eventTable).getAllByRole("row").slice(1)
    expect(within(rows[0]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "Park cleanup",
      "Sep 12, 2026",
      "Registered",
      "Attended",
      "3",
    ])
    // Dates are shown in the organization's zone: 22:00 UTC is still Aug 1 in Waterloo.
    expect(within(rows[1]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "Community dinner (event cancelled)",
      "Aug 1, 2026",
      "Cancelled",
      "—",
      "—",
    ])
  })

  it("shows the latest application and its answers on the Application tab", async () => {
    const user = userEvent.setup()
    render(<VolunteerProfile details={details} canRename={false} />)

    await user.click(screen.getByRole("tab", { name: "Application" }))
    expect(screen.getByText("Not this season")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open application" })).toHaveAttribute("href", "/admin/applications/a1")
    expect(screen.getByText("Why do you want to volunteer with us?").nextElementSibling).toHaveTextContent("To help out")
    expect(screen.getByText("This will not affect your application.")).toBeInTheDocument()
    expect(screen.getByText("Do you drive?").nextElementSibling).toHaveTextContent("Yes")
    // Managers never see internal notes.
    expect(screen.queryByRole("textbox", { name: "New internal note" })).not.toBeInTheDocument()
  })

  it("lets an admin add an internal note to the latest application from the profile", async () => {
    const user = userEvent.setup()
    mockAddNote.mockResolvedValue({
      ok: true,
      data: { id: "n1", body: "Great with kids", createdAt: "2026-11-04T20:40:00Z", authorName: "Amy Wang", isOwn: true, legacy: false },
    })
    render(<VolunteerProfile details={{ ...details, canManageNotes: true }} canRename />)

    await user.click(screen.getByRole("tab", { name: "Application" }))
    expect(screen.getByText("No notes yet.")).toBeInTheDocument()
    await user.type(screen.getByRole("textbox", { name: "New internal note" }), "Great with kids")
    await user.click(screen.getByRole("button", { name: "Add note" }))

    expect(mockAddNote).toHaveBeenCalledWith("a1", "Great with kids")
    const notes = await screen.findByRole("list", { name: "Internal notes, newest first" })
    expect(within(notes).getByText("Great with kids")).toBeInTheDocument()
    expect(within(notes).getByText("Amy Wang")).toBeInTheDocument()
  })

  it("goes back to the directory, with or without this profile open", () => {
    render(<VolunteerProfile details={details} canRename={false} />)
    expect(screen.getByRole("link", { name: "Show in the directory" })).toHaveAttribute(
      "href",
      "/admin/volunteers?volunteer=v1"
    )
    expect(screen.getByRole("link", { name: "Close profile" })).toHaveAttribute("href", "/admin/volunteers")
  })

  it("handles a volunteer with no application or signups", async () => {
    const user = userEvent.setup()
    render(
      <VolunteerProfile
        details={{
          ...details,
          latestApplication: null,
          events: [],
          eventsAttended: 0,
          hours: 0,
          lastActive: null,
          signedWaivers: [],
          volunteer: { ...details.volunteer, date_of_birth: null },
        }}
        canRename={false}
      />
    )

    expect(screen.getByText("No resume was submitted.")).toBeInTheDocument()
    expect(screen.getByText("No event signups yet.")).toBeInTheDocument()
    expect(screen.getByText("0 events attended · 0 hours")).toBeInTheDocument()
    expect(screen.getByText("Total hours").nextElementSibling).toHaveTextContent("0 hours")

    expect(screen.getByText("Last Active").nextElementSibling).toHaveTextContent("Never")
    expect(screen.getByText("Date of birth").nextElementSibling).toHaveTextContent("—")
    expect(screen.getByText("No signed waiver.")).toBeInTheDocument()

    await user.click(screen.getByRole("tab", { name: "Application" }))
    expect(screen.getByText("No application yet.")).toBeInTheDocument()
  })

  describe("joined date", () => {
    const row = (label: string) => screen.queryByText(label)?.nextElementSibling?.textContent

    it("is the day the application was approved, not the sign-up day", () => {
      render(
        <VolunteerProfile
          details={{
            ...details,
            volunteer: { ...details.volunteer, status: "approved" },
            latestApplication: { ...details.latestApplication!, status: "approved", reviewedAt: "2026-10-09T12:00:00Z" },
          }}
          canRename={false}
        />,
      )
      expect(row("Joined")).toBe("Oct 9, 2026")
      expect(row("Signed up")).toBe("Oct 1, 2026")
    })

    it("is not shown for someone who was never approved", () => {
      render(<VolunteerProfile details={details} canRename={false} />)
      expect(screen.queryByText("Joined")).not.toBeInTheDocument()
      expect(row("Signed up")).toBe("Oct 1, 2026")
    })
  })

  it("only offers rename when allowed", () => {
    const { rerender } = render(<VolunteerProfile details={details} canRename={false} />)
    expect(screen.queryByRole("button", { name: "Rename" })).not.toBeInTheDocument()

    rerender(<VolunteerProfile details={details} canRename />)
    expect(screen.getByRole("button", { name: "Rename" })).toBeInTheDocument()
  })

  it("renames and refreshes the page", async () => {
    const user = userEvent.setup()
    mockUpdateUserNameAction.mockResolvedValue({ ok: true, data: { firstName: "Samira", lastName: "Lee" } })
    render(<VolunteerProfile details={details} canRename />)

    await user.click(screen.getByRole("button", { name: "Rename" }))
    await user.clear(screen.getByLabelText("First name"))
    await user.type(screen.getByLabelText("First name"), "Samira")
    await user.click(screen.getByRole("button", { name: "Save name" }))

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(mockUpdateUserNameAction).toHaveBeenCalledWith("u1", { firstName: "Samira", lastName: "Lee" })
    expect(screen.queryByRole("form", { name: "Rename" })).not.toBeInTheDocument()
  })

  it("edits the profile and refreshes the page", async () => {
    const user = userEvent.setup()
    mockUpdateVolunteerProfileAction.mockResolvedValue({ ok: true, data: { id: "v1" } })
    render(<VolunteerProfile details={details} canRename={false} />)

    await user.click(screen.getByRole("button", { name: "Edit" }))
    expect(screen.getByLabelText("Phone")).toHaveValue("555-123-4567")
    await user.clear(screen.getByLabelText("Phone"))
    await user.type(screen.getByLabelText("Phone"), "555-000-1111")
    await user.click(screen.getByRole("button", { name: "Save" }))

    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(mockUpdateVolunteerProfileAction).toHaveBeenCalledWith(
      "v1",
      expect.objectContaining({
        phone: "555-000-1111",
        availability: [
          { weekday: "monday", shift: "evening" },
          { weekday: "saturday", shift: "evening" },
        ],
      })
    )
    expect(screen.queryByRole("form", { name: "Edit profile" })).not.toBeInTheDocument()
  })
})
