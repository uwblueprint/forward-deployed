import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadDraft } from "@/components/common/forms"
import type { CustomField } from "@/lib/customFieldAnswers"

import {
  deleteDraftAction,
  saveDraftAction,
  submitVolunteerApplicationAction,
  submitVolunteerOnboardingAction,
} from "../api/actions"
import { VolunteerOnboardingWizard } from "./VolunteerOnboardingWizard"

const FORM_ID = "volunteer-onboarding"

const { mockRefresh, mockUpload, mockStorageFrom } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockUpload: vi.fn(),
  mockStorageFrom: vi.fn(),
}))

// The real actions call createServerSupabaseClient(), which needs an actual
// Next.js request context (cookies(), connection()) that doesn't exist in a
// component test - mock the network/server boundary instead, same as any
// other external call.
vi.mock("../api/actions", () => ({
  submitVolunteerOnboardingAction: vi.fn(),
  submitVolunteerApplicationAction: vi.fn(),
  saveDraftAction: vi.fn(),
  deleteDraftAction: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({ storage: { from: mockStorageFrom } }),
}))

const mockOnboardingAction = vi.mocked(submitVolunteerOnboardingAction)
const mockApplicationAction = vi.mocked(submitVolunteerApplicationAction)
const mockSaveDraftAction = vi.mocked(saveDraftAction)
const mockDeleteDraftAction = vi.mocked(deleteDraftAction)

const QUESTIONS: CustomField[] = [
  {
    id: "q1",
    organization_id: "org-1",
    entity_type: "application",
    field_name: "What is your experience like working with children?",
    field_type: "textarea",
    required: true,
    options: [],
    position: 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
]

function pdfFile(name = "myresume.pdf") {
  return new File(["%PDF-1.4"], name, { type: "application/pdf" })
}

async function fillBasicInfo(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^Phone number/), "555-123-4567")
  await user.type(screen.getByLabelText(/^Location/), "London, UK")
}

async function fillAvailability(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("checkbox", { name: "Monday morning" }))
}

async function advanceToQuestions(user: ReturnType<typeof userEvent.setup>) {
  await fillBasicInfo(user)
  await user.click(screen.getByRole("button", { name: "Continue" }))
  await fillAvailability(user)
  await user.click(screen.getByRole("button", { name: "Continue" }))
  // Distinct from the stepper's own "Questions" label, which is on every step.
  await screen.findByText("Questions", { selector: "h2" })
}

async function fillQuestionsAndResume(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/What is your experience/), "Camp counsellor for 3 years")
  await user.upload(document.querySelector("input[type='file']")!, pdfFile())
  await screen.findByText("myresume.pdf")
}

async function advanceToReview(user: ReturnType<typeof userEvent.setup>) {
  await advanceToQuestions(user)
  await fillQuestionsAndResume(user)
  await user.click(screen.getByRole("button", { name: "Continue" }))
  await screen.findByText("Review", { selector: "h2" })
}

beforeEach(() => {
  localStorage.clear()
  mockOnboardingAction.mockReset()
  mockApplicationAction.mockReset()
  mockSaveDraftAction.mockReset()
  mockDeleteDraftAction.mockReset()
  mockRefresh.mockReset()
  mockUpload.mockReset()
  mockStorageFrom.mockReset()
  mockOnboardingAction.mockResolvedValue({ ok: true, data: { id: "volunteer-1" } })
  mockUpload.mockResolvedValue({ data: { path: "volunteer-1/resume.pdf" }, error: null })
  mockStorageFrom.mockReturnValue({ upload: mockUpload })
})

describe("VolunteerOnboardingWizard", () => {
  it("starts on Basic Info with no Back button when there's no existing profile", () => {
    render(<VolunteerOnboardingWizard />)

    expect(screen.getByText("Basic Info", { selector: "h2" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument()
  })

  it("starts on Questions when a volunteer profile already exists", () => {
    render(<VolunteerOnboardingWizard initialVolunteerId="volunteer-1" questions={QUESTIONS} />)

    expect(screen.getByText("Questions", { selector: "h2" })).toBeInTheDocument()
    expect(mockOnboardingAction).not.toHaveBeenCalled()
  })

  it("shows the name and email as a prefilled, read-only display instead of asking for it again", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard displayFirstName="Ada" displayLastName="Lovelace" displayEmail="ada@example.com" />)

    const firstName = screen.getByLabelText("First name")
    expect(firstName).toHaveValue("Ada")
    expect(screen.getByLabelText("Last name")).toHaveValue("Lovelace")
    expect(screen.getByLabelText(/^Email/)).toHaveValue("ada@example.com")
    expect(firstName).toHaveAttribute("readonly")

    await user.type(firstName, "x")
    expect(firstName).toHaveValue("Ada")
  })

  it("blocks advancing past Basic Info and shows field errors when data is invalid", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard />)

    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(screen.getByText("Basic Info", { selector: "h2" })).toBeInTheDocument()
    expect(screen.getByText("Location is required")).toBeInTheDocument()
  })

  it("blocks advancing past Availability without a selected slot", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard />)

    await fillBasicInfo(user)
    await user.click(screen.getByRole("button", { name: "Continue" }))
    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(screen.getByText("Select at least one time you're available")).toBeInTheDocument()
    expect(mockOnboardingAction).not.toHaveBeenCalled()
  })

  it("creates the volunteer profile once Availability validates, then shows Questions", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)

    expect(mockOnboardingAction).toHaveBeenCalledWith({
      phone: "555-123-4567",
      location: "London, UK",
      availability: [{ weekday: "monday", shift: "morning" }],
    })
    expect(screen.getByText(QUESTIONS[0].field_name)).toBeInTheDocument()
  })

  it("shows a session-expired message when profile creation fails", async () => {
    mockOnboardingAction.mockResolvedValue({ ok: false, error: { type: "unauthenticated" } })
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard />)

    await fillBasicInfo(user)
    await user.click(screen.getByRole("button", { name: "Continue" }))
    await fillAvailability(user)
    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(
      await screen.findByText("Your session has expired. Sign in again to finish onboarding.")
    ).toBeInTheDocument()
  })

  it("blocks advancing past Questions when a required question or the resume is missing", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(await screen.findByText(`${QUESTIONS[0].field_name} is required`)).toBeInTheDocument()
    expect(screen.getByText("Attach your resume as a PDF")).toBeInTheDocument()
  })

  it("uploads the resume to the volunteer's own storage folder and shows it attached", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.upload(document.querySelector("input[type='file']")!, pdfFile())

    await screen.findByText("myresume.pdf")
    expect(mockStorageFrom).toHaveBeenCalledWith("resumes")
    expect(mockUpload).toHaveBeenCalledWith("volunteer-1/resume.pdf", expect.any(File), { upsert: true })
  })

  it("saves a server-side draft of the answers and resume path on advancing past Questions", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)

    expect(mockSaveDraftAction).toHaveBeenCalledWith({
      q1: "Camp counsellor for 3 years",
      __resumePath: "volunteer-1/resume.pdf",
    })
  })

  it("blocks submission from Review until the consent checkbox is checked", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("button", { name: "Submit" }))

    expect(screen.getByText("You must accept the terms to continue")).toBeInTheDocument()
    expect(mockApplicationAction).not.toHaveBeenCalled()
  })

  it("submits the application, clears the draft, and refreshes the page", async () => {
    mockApplicationAction.mockResolvedValue({ ok: true, data: { id: "application-1" } })
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
    await user.click(screen.getByRole("button", { name: "Submit" }))

    await vi.waitFor(() => expect(mockRefresh).toHaveBeenCalled())
    expect(mockApplicationAction).toHaveBeenCalledWith(
      { q1: "Camp counsellor for 3 years" },
      "volunteer-1/resume.pdf"
    )
    expect(mockDeleteDraftAction).toHaveBeenCalled()
    expect(loadDraft(FORM_ID)).toBeUndefined()
  })

  it("shows a generic error and keeps the draft when the final submission reports a backend failure", async () => {
    mockApplicationAction.mockResolvedValue({ ok: false, error: { type: "backend", message: "boom" } })
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
    await user.click(screen.getByRole("button", { name: "Submit" }))

    expect(
      await screen.findByText("Something went wrong submitting your application. Please try again.")
    ).toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
    expect(loadDraft(FORM_ID)).not.toBeUndefined()
  })

  it("shows a generic error when the final submission rejects outright", async () => {
    mockApplicationAction.mockRejectedValue(new Error("boom"))
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
    await user.click(screen.getByRole("button", { name: "Submit" }))

    expect(
      await screen.findByText("Something went wrong submitting your application. Please try again.")
    ).toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it("jumps back to Basic Info from Review's Edit button", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("button", { name: "Edit Basic Info" }))

    expect(screen.getByText("Basic Info", { selector: "h2" })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Phone number/)).toHaveValue("555-123-4567")
  })
})
