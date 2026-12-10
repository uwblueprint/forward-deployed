import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadDraft, saveDraft } from "@/components/common/forms"
import type { CustomField } from "@/lib/customFieldAnswers"

import {
  deleteDraftAction,
  prepareSignedWaiverUploadAction,
  saveDraftAction,
  submitVolunteerApplicationAction,
  submitVolunteerOnboardingAction,
  updateMyOnboardingDetailsAction,
} from "../api/actions"
import { VolunteerOnboardingWizard } from "./VolunteerOnboardingWizard"

const FORM_ID = "volunteer-onboarding:signed-out"
const UPLOAD_ID = "11111111-1111-4111-8111-111111111111"
const RESUME_PATH = `volunteer-1/${UPLOAD_ID}.pdf`

const { mockRefresh, mockUpload, mockRemove, mockStorageFrom, mockUploadToSignedUrl } = vi.hoisted(() => ({
  mockRefresh: vi.fn(),
  mockUpload: vi.fn(),
  mockRemove: vi.fn(),
  mockStorageFrom: vi.fn(),
  mockUploadToSignedUrl: vi.fn(),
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
  updateMyOnboardingDetailsAction: vi.fn(),
  prepareSignedWaiverUploadAction: vi.fn(),
}))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({ storage: { from: mockStorageFrom } }),
}))

const mockOnboardingAction = vi.mocked(submitVolunteerOnboardingAction)
const mockApplicationAction = vi.mocked(submitVolunteerApplicationAction)
const mockSaveDraftAction = vi.mocked(saveDraftAction)
const mockDeleteDraftAction = vi.mocked(deleteDraftAction)
const mockUpdateDetailsAction = vi.mocked(updateMyOnboardingDetailsAction)
const mockPrepareWaiverAction = vi.mocked(prepareSignedWaiverUploadAction)
const WAIVER_PATH = "volunteer-1/22222222-2222-4222-8222-222222222222.jpg"

const QUESTIONS: CustomField[] = [
  {
    id: "q1",
    organization_id: "org-1",
    entity_type: "application",
    event_id: null,
    field_name: "What is your experience like working with children?",
    field_type: "textarea",
    required: true,
    description: null,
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
  await user.type(screen.getByLabelText(/^Date of birth/), "25/12/1990")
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
  mockUpdateDetailsAction.mockReset()
  mockRemove.mockReset()
  mockUpdateDetailsAction.mockResolvedValue({ ok: true, data: { id: "volunteer-1" } })
  mockUpload.mockResolvedValue({ data: { path: RESUME_PATH }, error: null })
  mockRemove.mockResolvedValue({ data: [], error: null })
  mockStorageFrom.mockReturnValue({ upload: mockUpload, remove: mockRemove, uploadToSignedUrl: mockUploadToSignedUrl })
  mockUploadToSignedUrl.mockReset()
  mockUploadToSignedUrl.mockResolvedValue({ data: { path: WAIVER_PATH }, error: null })
  mockPrepareWaiverAction.mockReset()
  mockPrepareWaiverAction.mockResolvedValue({ ok: true, data: { path: WAIVER_PATH, token: "token-1" } })
  vi.spyOn(crypto, "randomUUID").mockReturnValue(UPLOAD_ID)
})

describe("VolunteerOnboardingWizard", () => {
  it("starts on Basic Info with no Back button when there's no existing profile", () => {
    render(<VolunteerOnboardingWizard />)

    expect(screen.getByText("Basic Info", { selector: "h2" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continue" })).toBeInTheDocument()
  })

  it("marks the current step in the step bar and the finished ones as done", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard />)

    const steps = within(screen.getByRole("list", { name: "Application steps" })).getAllByRole("listitem")
    expect(steps.map((step) => step.textContent)).toEqual(["1Basic Info", "2Availability", "3Questions", "4Review"])
    expect(steps[0]).toHaveAttribute("aria-current", "step")

    await fillBasicInfo(user)
    await user.click(screen.getByRole("button", { name: "Continue" }))

    const after = within(screen.getByRole("list", { name: "Application steps" })).getAllByRole("listitem")
    expect(after[0]).not.toHaveAttribute("aria-current")
    expect(after[0]).toHaveTextContent("Basic Info (done)")
    expect(after[1]).toHaveAttribute("aria-current", "step")
  })

  it("lays out Basic Info as drawn: date of birth beside phone, email and location full width, a primary-location prompt", () => {
    render(<VolunteerOnboardingWizard displayEmail="ada@example.com" />)

    const dateOfBirth = screen.getByLabelText(/^Date of birth/)
    expect(dateOfBirth).toHaveAttribute("placeholder", "02/02/2026")
    expect(dateOfBirth).toHaveAttribute("aria-required", "true")
    expect(dateOfBirth).toHaveAttribute("autocomplete", "bday")
    expect(dateOfBirth).toHaveAccessibleDescription("Day, month, year, for example 25/12/1990")
    // Same row as Phone number, Date of birth first.
    const row = dateOfBirth.closest(".grid")!
    expect(within(row as HTMLElement).getByLabelText(/^Phone number/)).toBeInTheDocument()

    expect(screen.getByLabelText(/^Location/)).toHaveAttribute("placeholder", "Enter your primary location")
    expect(screen.getByLabelText(/^Phone number/)).toHaveAttribute("aria-required", "true")
    expect(screen.getByLabelText(/^Email/)).toHaveAttribute("readonly")
  })

  it("asks the questions without required or optional markers, with the drawn placeholder", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)

    expect(screen.getByLabelText(QUESTIONS[0].field_name)).toHaveAttribute("placeholder", "Type your response here.")
    expect(screen.getByLabelText(QUESTIONS[0].field_name)).toHaveAttribute("aria-required", "true")
    expect(screen.queryByText("(optional)")).not.toBeInTheDocument()
    expect(screen.getByText("Attach your resume as a PDF.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Upload" })).toBeInTheDocument()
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
    expect(screen.getByText("Date of birth is required")).toBeInTheDocument()
  })

  it("says how to write the date of birth when it can't be read, and won't move on", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard />)

    await fillBasicInfo(user)
    const dateOfBirth = screen.getByLabelText(/^Date of birth/)
    await user.clear(dateOfBirth)
    await user.type(dateOfBirth, "12/25/1990")
    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(screen.getByText("Basic Info", { selector: "h2" })).toBeInTheDocument()
    expect(dateOfBirth).toHaveAttribute("aria-invalid", "true")
    expect(dateOfBirth).toHaveAccessibleDescription(
      "Enter a real date as DD/MM/YYYY Day, month, year, for example 25/12/1990"
    )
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
      dateOfBirth: "25/12/1990",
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

  it("stays on Questions when an answer is missing, even with the resume attached", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.upload(document.querySelector("input[type='file']")!, pdfFile())
    await screen.findByText("myresume.pdf")
    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(await screen.findByText(`${QUESTIONS[0].field_name} is required`)).toBeInTheDocument()
    expect(screen.getByText("Questions", { selector: "h2" })).toBeInTheDocument()
    expect(mockSaveDraftAction).not.toHaveBeenCalled()
  })

  it("shows the organization's helper text under a question", async () => {
    const user = userEvent.setup()
    render(
      <VolunteerOnboardingWizard questions={[{ ...QUESTIONS[0], description: "This will not affect your application." }]} />
    )

    await advanceToQuestions(user)

    expect(screen.getByLabelText(/What is your experience/)).toHaveAccessibleDescription(
      "This will not affect your application."
    )
  })

  describe("when the organization has a waiver", () => {
    async function attachWaiver(user: ReturnType<typeof userEvent.setup>) {
      const signed = new File([new Uint8Array(2048)], "signed-waiver.jpg", { type: "image/jpeg" })
      await user.upload(screen.getByLabelText(/^Waiver/), signed)
      await screen.findByText("signed-waiver.jpg")
      return signed
    }

    it("asks for the signed copy, with a link to download the waiver", async () => {
      const user = userEvent.setup()
      render(<VolunteerOnboardingWizard questions={QUESTIONS} requiresWaiver />)

      await advanceToQuestions(user)

      expect(screen.getByRole("link", { name: "Download the waiver" })).toHaveAttribute("href", "/volunteers/onboarding/waiver")
      expect(screen.getByRole("button", { name: "Upload signed waiver" })).toHaveAccessibleDescription(
        /sign it, and attach the signed copy as a PDF or photo/
      )
    })

    it("won't move on from Questions without it", async () => {
      const user = userEvent.setup()
      render(<VolunteerOnboardingWizard questions={QUESTIONS} requiresWaiver />)

      await advanceToQuestions(user)
      await fillQuestionsAndResume(user)
      await user.click(screen.getByRole("button", { name: "Continue" }))

      expect(await screen.findByText("Attach the signed waiver")).toBeInTheDocument()
      expect(screen.getByText("Questions", { selector: "h2" })).toBeInTheDocument()
    })

    it("uploads the signed copy to the slot the server named, keeps it in the draft, and submits it", async () => {
      mockApplicationAction.mockResolvedValue({ ok: true, data: { id: "application-1", status: "pending" } })
      const user = userEvent.setup()
      render(<VolunteerOnboardingWizard questions={QUESTIONS} requiresWaiver />)

      await advanceToQuestions(user)
      await fillQuestionsAndResume(user)
      const signed = await attachWaiver(user)

      expect(mockPrepareWaiverAction).toHaveBeenCalledWith({ contentType: "image/jpeg", size: 2048 })
      expect(mockStorageFrom).toHaveBeenCalledWith("signed-waivers")
      expect(mockUploadToSignedUrl).toHaveBeenCalledWith(WAIVER_PATH, "token-1", signed, { contentType: "image/jpeg" })
      expect(screen.getByText("Image · 2 KB")).toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: "Continue" }))
      await screen.findByText("Review", { selector: "h2" })
      expect(mockSaveDraftAction).toHaveBeenCalledWith(
        expect.objectContaining({ __waiverPath: WAIVER_PATH, __waiverName: "signed-waiver.jpg", __waiverSize: 2048 })
      )
      expect(screen.getByText("Waiver").nextElementSibling).toHaveTextContent("signed-waiver.jpg")

      await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
      await user.click(screen.getByRole("button", { name: "Submit" }))

      await vi.waitFor(() => expect(mockRefresh).toHaveBeenCalled())
      expect(mockApplicationAction.mock.calls[0][4]).toEqual({ path: WAIVER_PATH, name: "signed-waiver.jpg" })
    })

    it("refuses a file that isn't a PDF or photo without uploading it", async () => {
      const user = userEvent.setup({ applyAccept: false })
      render(<VolunteerOnboardingWizard questions={QUESTIONS} requiresWaiver />)

      await advanceToQuestions(user)
      await user.upload(screen.getByLabelText(/^Waiver/), new File(["x"], "waiver.docx", { type: "application/msword" }))

      expect(await screen.findByText("Attach a PDF or a photo (JPG, PNG or WebP)")).toBeInTheDocument()
      expect(mockPrepareWaiverAction).not.toHaveBeenCalled()
    })

    it("removes an attached copy that hasn't been submitted", async () => {
      const user = userEvent.setup()
      render(<VolunteerOnboardingWizard questions={QUESTIONS} requiresWaiver />)

      await advanceToQuestions(user)
      await attachWaiver(user)
      await user.click(screen.getByRole("button", { name: "Remove waiver" }))

      expect(mockRemove).toHaveBeenCalledWith([WAIVER_PATH])
      expect(screen.getByRole("button", { name: "Upload signed waiver" })).toBeInTheDocument()
    })

    it("goes back to Questions when the server finds the waiver missing at submit", async () => {
      mockApplicationAction.mockResolvedValue({
        ok: false,
        error: { type: "validation", fieldErrors: { waiver: ["The waiver upload didn't finish. Attach it again."] } },
      })
      const user = userEvent.setup()
      render(<VolunteerOnboardingWizard questions={QUESTIONS} requiresWaiver />)

      await advanceToQuestions(user)
      await fillQuestionsAndResume(user)
      await attachWaiver(user)
      await user.click(screen.getByRole("button", { name: "Continue" }))
      await screen.findByText("Review", { selector: "h2" })
      await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
      await user.click(screen.getByRole("button", { name: "Submit" }))

      expect(await screen.findByText("The waiver upload didn't finish. Attach it again.")).toBeInTheDocument()
      expect(screen.getByText("Questions", { selector: "h2" })).toBeInTheDocument()
      expect(mockRefresh).not.toHaveBeenCalled()
    })
  })

  it("clears a question's error once it is answered, and shows what was wrong with a rejected file", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.click(screen.getByRole("button", { name: "Continue" }))
    const required = `${QUESTIONS[0].field_name} is required`
    expect(await screen.findByText(required)).toBeInTheDocument()

    await user.type(screen.getByLabelText(new RegExp(QUESTIONS[0].field_name.slice(0, 20))), "Two years of tutoring")
    expect(screen.queryByText(required)).not.toBeInTheDocument()

    // The form still says a resume is missing; a file that is too big gets its own reason.
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf", { type: "application/pdf" })
    await user.upload(document.querySelector("input[type='file']")!, big)
    expect(await screen.findByText("Attach a PDF of 5 MB or less")).toBeInTheDocument()
    expect(screen.queryByText("Attach your resume as a PDF")).not.toBeInTheDocument()
  })

  it("uploads the resume to the volunteer's own storage folder and shows it attached", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.upload(document.querySelector("input[type='file']")!, pdfFile())

    await screen.findByText("myresume.pdf")
    expect(mockStorageFrom).toHaveBeenCalledWith("resumes")
    expect(mockUpload).toHaveBeenCalledWith(RESUME_PATH, expect.any(File))
  })

  it("saves a server-side draft of the answers, resume path and the file's own name and size on advancing past Questions", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)

    expect(mockSaveDraftAction).toHaveBeenCalledWith({
      q1: "Camp counsellor for 3 years",
      __resumePath: RESUME_PATH,
      __resumeName: "myresume.pdf",
      __resumeSize: expect.any(Number),
    })
  })

  it("shows the resume's original file name on Review, not the stored name", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)

    expect(screen.getByText("myresume.pdf")).toBeInTheDocument()
    expect(screen.getByText(/^PDF · \d/)).toBeInTheDocument()
    expect(screen.queryByText(RESUME_PATH.split("/").pop()!)).not.toBeInTheDocument()
    // Review is read-only: no way to remove the file from here.
    expect(screen.queryByRole("button", { name: "Remove resume" })).not.toBeInTheDocument()
    expect(screen.getByText("Weekly availability", { selector: "p" })).toBeVisible()
  })

  it("shows the date of birth on Review with the month spelled out", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)

    const basicInfo = screen.getByText("Date of birth", { selector: "dt" }).parentElement!
    expect(basicInfo).toHaveTextContent("25 December 1990")
  })

  it("blocks submission from Review until the consent checkbox is checked", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("button", { name: "Submit" }))

    expect(screen.getByText("Confirm that your answers are honest and true to continue.")).toBeInTheDocument()
    expect(
      screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." })
    ).toHaveAccessibleDescription("Confirm that your answers are honest and true to continue.")
    expect(mockApplicationAction).not.toHaveBeenCalled()
  })

  it("submits the application, clears the draft, and refreshes the page", async () => {
    mockApplicationAction.mockResolvedValue({ ok: true, data: { id: "application-1", status: "pending" } })
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
    await user.click(screen.getByRole("button", { name: "Submit" }))

    await vi.waitFor(() => expect(mockRefresh).toHaveBeenCalled())
    // The original name and size travel with the stored path, for staff to see.
    expect(mockApplicationAction).toHaveBeenCalledWith(
      { q1: "Camp counsellor for 3 years" },
      RESUME_PATH,
      true,
      { name: "myresume.pdf", size: 8 },
      // No waiver: the organization doesn't ask for one.
      undefined
    )
    expect(mockDeleteDraftAction).toHaveBeenCalled()
    expect(loadDraft(FORM_ID)).toBeUndefined()
  })

  it("refreshes into the status page when the organization accepted the application straight away", async () => {
    mockApplicationAction.mockResolvedValue({ ok: true, data: { id: "application-1", status: "approved" } })
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToReview(user)
    await user.click(screen.getByRole("checkbox", { name: "I confirm that my answers were honest and true." }))
    await user.click(screen.getByRole("button", { name: "Submit" }))

    // The page then reads the approval and shows "You're in!".
    await vi.waitFor(() => expect(mockRefresh).toHaveBeenCalled())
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

  it("refuses a resume over 5 MB without uploading it", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.pdf", { type: "application/pdf" })
    await user.upload(document.querySelector("input[type='file']")!, big)

    expect(await screen.findByText("Attach a PDF of 5 MB or less")).toBeInTheDocument()
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("refuses an empty resume without uploading it", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.upload(document.querySelector("input[type='file']")!, new File([], "empty.pdf", { type: "application/pdf" }))

    expect(await screen.findByText("Attach a PDF that isn’t empty")).toBeInTheDocument()
    expect(mockUpload).not.toHaveBeenCalled()
  })

  it("deletes an uploaded resume that is removed before submitting", async () => {
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard questions={QUESTIONS} />)

    await advanceToQuestions(user)
    await user.upload(document.querySelector("input[type='file']")!, pdfFile())
    await screen.findByText("myresume.pdf")
    await user.click(screen.getByRole("button", { name: "Remove resume" }))

    expect(mockRemove).toHaveBeenCalledWith([RESUME_PATH])
  })

  it("prefills an existing profile and saves changes to it instead of creating another", async () => {
    const user = userEvent.setup()
    render(
      <VolunteerOnboardingWizard
        initialVolunteerId="volunteer-1"
        initialProfile={{
          phone: "555-123-4567",
          location: "London, UK",
          dateOfBirth: "1990-12-25",
          availability: [{ weekday: "monday", shift: "morning" }],
        }}
        questions={QUESTIONS}
      />
    )

    await user.click(screen.getByRole("button", { name: "Back" }))
    await user.click(screen.getByRole("checkbox", { name: "Tuesday evening" }))
    await user.click(screen.getByRole("button", { name: "Continue" }))

    await screen.findByText("Questions", { selector: "h2" })
    expect(mockUpdateDetailsAction).toHaveBeenCalledWith({
      phone: "555-123-4567",
      location: "London, UK",
      dateOfBirth: "25/12/1990",
      availability: [
        { weekday: "monday", shift: "morning" },
        { weekday: "tuesday", shift: "evening" },
      ],
    })
    expect(mockOnboardingAction).not.toHaveBeenCalled()
  })

  it("shows a saved date of birth in the field's own DD/MM/YYYY form when the wizard is resumed", () => {
    render(
      <VolunteerOnboardingWizard
        initialProfile={{ phone: "555-123-4567", location: "London, UK", dateOfBirth: "1990-12-25", availability: [] }}
      />
    )

    expect(screen.getByLabelText(/^Date of birth/)).toHaveValue("25/12/1990")
  })

  it("keeps the browser draft under the signed-in account and drops the old shared one", async () => {
    saveDraft("volunteer-onboarding", [{ phone: "someone else's" }])
    const user = userEvent.setup()
    render(<VolunteerOnboardingWizard userId="user-1" />)

    await user.type(screen.getByLabelText(/^Phone number/), "555-123-4567")

    expect(screen.getByLabelText(/^Phone number/)).toHaveValue("555-123-4567")
    expect(loadDraft("volunteer-onboarding:user-1")).not.toBeUndefined()
    expect(loadDraft("volunteer-onboarding")).toBeUndefined()
    expect(loadDraft("volunteer-onboarding:user-2")).toBeUndefined()
  })
})
