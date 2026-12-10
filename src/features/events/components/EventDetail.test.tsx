import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { CustomField } from "@/lib/customFieldAnswers"

import { toast } from "@/components/ui/toast"

import { cancelRegistrationAction, prepareRegistrationUploadAction, registerForEventAction } from "../api/actions"
import type { EventDetails } from "../api/eventDetails"
import { EventDetail } from "./EventDetail"
import { NOW, testEvent } from "./testEvent"

// The real actions need a Next.js request context; mock the server boundary.
vi.mock("../api/actions", () => ({
  registerForEventAction: vi.fn(),
  cancelRegistrationAction: vi.fn(),
  prepareRegistrationUploadAction: vi.fn(),
}))

// The browser's storage client: uploads go straight to storage with a signed token.
const { mockUploadToSignedUrl, mockRemove } = vi.hoisted(() => ({
  mockUploadToSignedUrl: vi.fn(),
  mockRemove: vi.fn(),
}))
vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: () => ({
    storage: { from: () => ({ uploadToSignedUrl: mockUploadToSignedUrl, remove: mockRemove }) },
  }),
}))

const mockRefresh = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, replace: vi.fn(), push: vi.fn(), back: vi.fn() }),
}))

vi.mock("@/components/ui/toast", () => {
  const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() })
  return { toast }
})
const mockToast = vi.mocked(toast)

const mockRegister = vi.mocked(registerForEventAction)
const mockCancel = vi.mocked(cancelRegistrationAction)
const mockPrepareUpload = vi.mocked(prepareRegistrationUploadAction)
const NO_EXTRAS = { roleId: null, signedWaiver: null }

function question(overrides: Partial<CustomField>): CustomField {
  return {
    id: "q1",
    organization_id: "org-1",
    entity_type: "registration",
    event_id: null,
    field_name: "Why do you want to join?",
    field_type: "textarea",
    required: true,
    description: null,
    options: [],
    position: 0,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

const questions = [
  question({}),
  question({ id: "q2", field_name: "Shirt size", field_type: "select", options: ["S", "M", "L"], required: false, position: 1 }),
]

function renderDetail(overrides: Partial<EventDetails> = {}) {
  return render(
    <EventDetail
      event={testEvent()}
      questions={[]}
      registration={null}
      volunteerStatus="approved"
      now={NOW}
      {...overrides}
    />
  )
}

const registerButton = () => screen.getByRole("button", { name: /^Register/ })
const submitButton = () => screen.getByRole("button", { name: /^Submit/ })

beforeEach(() => {
  mockRegister.mockReset()
  mockCancel.mockReset()
  mockRefresh.mockReset()
  mockToast.mockReset()
  mockToast.success.mockReset()
  mockPrepareUpload.mockReset()
  mockUploadToSignedUrl.mockReset().mockResolvedValue({ data: {}, error: null })
  mockRemove.mockReset().mockResolvedValue({ data: [], error: null })
})

describe("EventDetail", () => {
  it("shows the event details, spots available, and an enabled register button", () => {
    renderDetail()

    expect(screen.getByRole("heading", { name: "Community Food Pantry Sort" })).toBeInTheDocument()
    expect(screen.getByText("Sort and pack donated groceries.")).toBeInTheDocument()
    expect(screen.getByText("Saturday, Oct 31")).toBeInTheDocument()
    expect(screen.getByText("Eastside Community Hub, 120 Example Street")).toBeInTheDocument()
    expect(screen.getByText("Closed-toe shoes.")).toBeInTheDocument()
    expect(screen.getByText("33 spots available")).toBeInTheDocument()
    expect(registerButton()).toBeEnabled()
  })

  it("registers straight away when there are no questions", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail()

    await user.click(registerButton())

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {}, NO_EXTRAS)
    // Step 3 (Figma "Registration complete"): the banner, the chip, cancel, and a toast.
    expect(await screen.findByText("Your spot is secured!")).toBeInTheDocument()
    expect(screen.getByText("Registered")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Cancel registration" })).toBeInTheDocument()
    expect(mockToast.success).toHaveBeenCalledWith("Submission success!", {
      description: "You're registered for Community Food Pantry Sort.",
    })
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("shows the secured banner to a volunteer who is already registered", () => {
    renderDetail({ registration: { id: "reg-1", status: "registered" } })

    expect(screen.getByText("Your spot is secured!")).toBeInTheDocument()
    expect(screen.getByText("Registered")).toBeInTheDocument()
  })

  it("shows the custom questions before registering and submits the answers", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail({ questions })

    await user.click(registerButton())

    // Step 2: the questions, and nothing submitted yet.
    expect(mockRegister).not.toHaveBeenCalled()
    expect(screen.getByRole("heading", { name: "Registration" })).toBeInTheDocument()
    expect(screen.getByLabelText(/Why do you want to join\?/)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Why do you want to join\?/), "To help out")
    await user.click(screen.getByRole("combobox", { name: /Shirt size/ }))
    await user.click(await screen.findByRole("option", { name: "M" }))
    expect(screen.queryByRole("button", { name: /^Register/ })).not.toBeInTheDocument()
    await user.click(submitButton())

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, { q1: "To help out", q2: "M" }, NO_EXTRAS)
    expect(await screen.findByText("Registered")).toBeInTheDocument()
  })

  it("requires required answers before submitting", async () => {
    const user = userEvent.setup()
    renderDetail({ questions })

    await user.click(registerButton())
    await user.click(submitButton())

    expect(mockRegister).not.toHaveBeenCalled()
    expect(screen.getByText("Why do you want to join? is required")).toBeInTheDocument()
    expect(screen.getByLabelText(/Why do you want to join\?/)).toHaveAttribute("aria-invalid", "true")
  })

  it("drops an answer's error once it is answered", async () => {
    const user = userEvent.setup()
    renderDetail({ questions })

    await user.click(registerButton())
    await user.click(submitButton())
    expect(screen.getByText("Why do you want to join? is required")).toBeInTheDocument()

    await user.type(screen.getByLabelText(/Why do you want to join\?/), "To help out")

    expect(screen.queryByText("Why do you want to join? is required")).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Why do you want to join\?/)).not.toHaveAttribute("aria-invalid", "true")
  })

  it("blocks a pending volunteer from registering and says why", () => {
    renderDetail({ volunteerStatus: "pending" })

    expect(registerButton()).toBeDisabled()
    expect(screen.getByText("Not eligible")).toBeInTheDocument()
    expect(screen.getByText(/application is still under review/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "View your application" })).toHaveAttribute("href", "/volunteers/onboarding")
  })

  it("offers a rejected volunteer Apply Again where it says they can't register", () => {
    renderDetail({ volunteerStatus: "rejected" })

    expect(registerButton()).toBeDisabled()
    expect(screen.getByText("Only approved volunteers can register for events.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Apply Again" })).toHaveAttribute("href", "/volunteers/onboarding?reapply=1")
  })

  it.each([
    ["closed", { registration_deadline: "2026-11-01T00:00:00.000Z" }, "Registration closed"],
    ["full", { capacity: 7 }, "Event full"],
    ["unavailable", { status: "draft" as const }, "Unavailable"],
  ])("disables registration for a %s event", (_state, overrides, label) => {
    renderDetail({ event: testEvent(overrides) })

    expect(screen.getByRole("button", { name: label })).toBeDisabled()
  })

  it("doesn't guess why the server refused an approved-looking volunteer", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: false, error: { type: "not-eligible" } })
    // Status said approved at render, but approval may have been revoked since.
    renderDetail()

    await user.click(registerButton())

    expect(
      await screen.findByText("You can't register for this event right now. Refresh the page to see its latest status.")
    ).toBeInTheDocument()
    expect(screen.queryByText(/closed/)).not.toBeInTheDocument()
    expect(screen.queryByText("Registered")).not.toBeInTheDocument()
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("announces feedback through a live region that's always mounted", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: false, error: { type: "full" } })
    const { container } = renderDetail()

    const live = container.querySelector('[aria-live="polite"]')
    expect(live).toBeInTheDocument()
    expect(live).toBeEmptyDOMElement()

    await user.click(registerButton())

    expect(await screen.findByText("Sorry, this event just filled up.")).toBeInTheDocument()
    expect(container.querySelector('[aria-live="polite"]')).toBe(live)
    expect(live).toHaveTextContent("Sorry, this event just filled up.")
  })

  it("re-registers after a cancellation without asking the questions again", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail({ questions, registration: { id: "reg-1", status: "cancelled" } })

    await user.click(registerButton())

    expect(screen.queryByRole("heading", { name: "Registration" })).not.toBeInTheDocument()
    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {}, NO_EXTRAS)
    expect(await screen.findByRole("button", { name: "Cancel registration" })).toBeInTheDocument()
  })

  it("shows a cancelled event's state with no register or cancel actions", () => {
    renderDetail({ event: testEvent({ status: "cancelled" }), registration: { id: "reg-1", status: "registered" } })

    expect(screen.getByText("Cancelled")).toBeInTheDocument()
    expect(screen.getByText("This event was cancelled.")).toBeInTheDocument()
    expect(screen.queryByText("Registered")).not.toBeInTheDocument()
    expect(screen.queryByText("Your spot is secured!")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Register|Cancel registration/ })).not.toBeInTheDocument()
  })

  it.each([
    ["a staff-completed", { status: "completed" as const }],
    ["an ended", { starts_at: "2026-11-01T22:00:00.000Z", ends_at: "2026-11-02T00:00:00.000Z" }],
  ])("shows %s event as completed, with no register or cancel actions", (_kind, overrides) => {
    renderDetail({ event: testEvent(overrides), registration: { id: "reg-1", status: "registered" } })

    expect(screen.getByText("Completed")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "This event is completed" })).toBeDisabled()
    expect(screen.queryByText("Your spot is secured!")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Register|Cancel registration/ })).not.toBeInTheDocument()
  })

  it("says Attended on a completed event the volunteer attended", () => {
    renderDetail({
      event: testEvent({ status: "completed" }),
      registration: { id: "reg-1", status: "registered", attendance_status: "attended" },
    })

    expect(screen.getByText("Attended")).toBeInTheDocument()
    expect(screen.queryByText("Completed")).not.toBeInTheDocument()
  })

  it("says a full event is fully registered", () => {
    renderDetail({ event: testEvent({ capacity: 7 }) })

    expect(screen.getByText("Event is fully registered")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Event full" })).toBeDisabled()
  })

  it("offers Read more on a long description and toggles it", async () => {
    const user = userEvent.setup()
    renderDetail({ event: testEvent({ description: "Sort and pack donated groceries. ".repeat(8).trim() }) })

    const toggle = screen.getByRole("button", { name: "Read more" })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    await user.click(toggle)
    expect(screen.getByRole("button", { name: "Read less" })).toHaveAttribute("aria-expanded", "true")
  })

  it("has no Read more on a short description", () => {
    renderDetail()

    expect(screen.queryByRole("button", { name: "Read more" })).not.toBeInTheDocument()
  })

  it("explains a full event and refreshes the counts", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: false, error: { type: "full" } })
    renderDetail()

    await user.click(registerButton())

    expect(await screen.findByText("Sorry, this event just filled up.")).toBeInTheDocument()
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("never shows a raw backend message", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
    renderDetail()

    await user.click(registerButton())

    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument()
    expect(screen.queryByText(/relation does not exist/)).not.toBeInTheDocument()
  })

  it("shows server-side answer errors next to the question", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({
      ok: false,
      error: { type: "validation", fieldErrors: { q1: ["Why do you want to join? has an invalid value"] } },
    })
    renderDetail({ questions })

    await user.click(registerButton())
    await user.type(screen.getByLabelText(/Why do you want to join\?/), "Because")
    await user.click(submitButton())

    expect(await screen.findByText("Why do you want to join? has an invalid value")).toBeInTheDocument()
    expect(screen.getByText("Check your answers and try again.")).toBeInTheDocument()
  })

  it("cancels an existing registration", async () => {
    const user = userEvent.setup()
    mockCancel.mockResolvedValue({ ok: true, data: { id: "reg-1" } })
    renderDetail({ registration: { id: "reg-1", status: "registered" } })

    expect(screen.queryByRole("button", { name: /^Register/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Cancel registration" }))

    // Nothing happens until the volunteer confirms.
    const dialog = await screen.findByRole("dialog", { name: "Cancel your registration?" })
    expect(mockCancel).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole("button", { name: "Cancel registration" }))

    expect(mockCancel).toHaveBeenCalledWith("reg-1")
    expect(await screen.findByRole("button", { name: /^Register/ })).toBeEnabled()
    expect(mockToast).toHaveBeenCalledWith({
      title: "Registration cancelled",
      description: "You gave up your spot at Community Food Pantry Sort.",
    })
    expect(screen.queryByText("Your spot is secured!")).not.toBeInTheDocument()
  })

  it("keeps the registration when the volunteer backs out of the confirmation", async () => {
    const user = userEvent.setup()
    renderDetail({ registration: { id: "reg-1", status: "registered" } })

    await user.click(screen.getByRole("button", { name: "Cancel registration" }))
    await user.click(await screen.findByRole("button", { name: "Keep registration" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(mockCancel).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Cancel registration" })).toBeEnabled()
  })

  it.each([
    ["not-eligible", "This registration can't be cancelled anymore."],
    ["attendance-recorded", /attendance for this event has already been recorded/],
  ] as const)("explains a refused cancellation (%s)", async (type, message) => {
    const user = userEvent.setup()
    mockCancel.mockResolvedValue({ ok: false, error: { type } })
    renderDetail({ registration: { id: "reg-1", status: "registered" } })

    await user.click(screen.getByRole("button", { name: "Cancel registration" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Cancel registration" }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})

describe("EventDetail sign-ups that wait for staff", () => {
  it("asks to join an event that needs approval, then shows it in review", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "pending" } })
    renderDetail({ event: testEvent({ requires_approval: true }) })

    await user.click(screen.getByRole("button", { name: /^Request to join/ }))

    expect(await screen.findByText("Your application is in review")).toBeInTheDocument()
    expect(screen.getByText("In review")).toBeInTheDocument()
    expect(mockToast.success).toHaveBeenCalledWith("Submission success!", {
      description: "Your request to join Community Food Pantry Sort is in review.",
    })
    // A request can be withdrawn.
    expect(screen.getByRole("button", { name: "Cancel registration" })).toBeEnabled()
  })

  it("offers the waitlist on a full event that keeps one", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "pending" } })
    renderDetail({ event: testEvent({ capacity: 7, waitlist_enabled: true }) })

    await user.click(screen.getByRole("button", { name: /^Register for waitlist/ }))

    expect(await screen.findByText("You're on the waitlist")).toBeInTheDocument()
    expect(screen.getByText("On waitlist")).toBeInTheDocument()
  })

  it("lets a volunteer withdraw a sign-up that is waiting", async () => {
    const user = userEvent.setup()
    mockCancel.mockResolvedValue({ ok: true, data: { id: "reg-1" } })
    renderDetail({ event: testEvent({ requires_approval: true }), registration: { id: "reg-1", status: "pending" } })

    await user.click(screen.getByRole("button", { name: "Cancel registration" }))
    const dialog = await screen.findByRole("dialog", { name: "Cancel your registration?" })
    expect(dialog).toHaveTextContent("You'll withdraw your request to join Community Food Pantry Sort.")
    await user.click(within(dialog).getByRole("button", { name: "Cancel registration" }))

    expect(mockCancel).toHaveBeenCalledWith("reg-1")
    expect(mockToast).toHaveBeenCalledWith({
      title: "Registration cancelled",
      description: "You withdrew your sign-up for Community Food Pantry Sort.",
    })
  })

  it("says a turned-down sign-up wasn't accepted, with nothing to send again", () => {
    renderDetail({ registration: { id: "reg-1", status: "rejected" } })

    expect(screen.getByText("Not accepted")).toBeInTheDocument()
    expect(screen.getByText("Your registration wasn't accepted")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Register|Request to join|Cancel registration/ })).not.toBeInTheDocument()
  })
})

describe("EventDetail roles, waivers, files and documents", () => {
  const roles = [
    { id: "r1", name: "Greeter", spots: 2, taken: 2 },
    { id: "r2", name: "Runner", spots: 5, taken: 1 },
  ]

  it("asks for a role, with a full one unavailable, and sends the choice", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail({ roles })

    await user.click(registerButton())
    expect(screen.getByRole("radio", { name: /Greeter/ })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByText("This role is full")).toBeInTheDocument()
    expect(screen.getByText("4 spots left")).toBeInTheDocument()

    await user.click(submitButton())
    expect(screen.getByText("Choose a role")).toBeInTheDocument()
    expect(mockRegister).not.toHaveBeenCalled()

    await user.click(screen.getByRole("radio", { name: /Runner/ }))
    await user.click(submitButton())

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {}, { roleId: "r2", signedWaiver: null })
    expect(await screen.findByText("Your role")).toBeInTheDocument()
    expect(screen.getByText("Runner")).toBeInTheDocument()
  })

  it("asks for the signed waiver, uploads it, and sends it with the sign-up", async () => {
    const user = userEvent.setup()
    mockPrepareUpload.mockResolvedValue({
      ok: true,
      data: { bucket: "signed-waivers", path: "volunteer-1/abc.pdf", token: "t" },
    })
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail({ waiver: { source: "organization", signed: false } })

    await user.click(registerButton())
    expect(screen.getByRole("link", { name: "Download the waiver" })).toHaveAttribute(
      "href",
      `/events/${testEvent().id}/waiver`
    )
    await user.click(submitButton())
    expect(screen.getByText("Upload your signed waiver")).toBeInTheDocument()

    const file = new File(["%PDF"], "signed.pdf", { type: "application/pdf" })
    await user.upload(screen.getByTestId("file-input-Waiver"), file)
    expect(await screen.findByText("signed.pdf")).toBeInTheDocument()
    expect(mockPrepareUpload).toHaveBeenCalledWith({ kind: "waiver", type: "application/pdf", size: 4 })
    expect(mockUploadToSignedUrl).toHaveBeenCalledWith("volunteer-1/abc.pdf", "t", file, { contentType: "application/pdf" })

    await user.click(submitButton())
    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {}, {
      roleId: null,
      signedWaiver: { path: "volunteer-1/abc.pdf", fileName: "signed.pdf", fileSize: 4 },
    })
  })

  it("doesn't ask for a waiver already signed for this event", async () => {
    const user = userEvent.setup()
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail({ waiver: { source: "event", signed: true } })

    await user.click(registerButton())

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {}, NO_EXTRAS)
  })

  it("uploads a file answer and sends its path", async () => {
    const user = userEvent.setup()
    mockPrepareUpload.mockResolvedValue({
      ok: true,
      data: { bucket: "registration-files", path: "volunteer-1/check.png", token: "t" },
    })
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1", status: "registered" } })
    renderDetail({
      questions: [question({ id: "q3", field_name: "Police check", field_type: "file", description: "A scan is fine." })],
    })

    await user.click(registerButton())
    expect(screen.getByText("A scan is fine.")).toBeInTheDocument()

    // Too big: refused in the browser, nothing uploaded.
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.png", { type: "image/png" })
    await user.upload(screen.getByTestId("file-input-Police check"), big)
    expect(await screen.findByText("Attach a file of 5 MB or less.")).toBeInTheDocument()
    expect(mockPrepareUpload).not.toHaveBeenCalled()

    await user.upload(screen.getByTestId("file-input-Police check"), new File(["png"], "check.png", { type: "image/png" }))
    expect(await screen.findByText("check.png")).toBeInTheDocument()
    await user.click(submitButton())

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, { q3: "volunteer-1/check.png" }, NO_EXTRAS)
  })

  it("asks for the files again when the server refuses the sign-up", async () => {
    const user = userEvent.setup()
    mockPrepareUpload.mockResolvedValue({
      ok: true,
      data: { bucket: "registration-files", path: "volunteer-1/check.png", token: "t" },
    })
    mockRegister.mockResolvedValue({ ok: false, error: { type: "full" } })
    renderDetail({ questions: [question({ id: "q3", field_name: "Police check", field_type: "file" })] })

    await user.click(registerButton())
    await user.upload(screen.getByTestId("file-input-Police check"), new File(["png"], "check.png", { type: "image/png" }))
    await screen.findByText("check.png")
    await user.click(submitButton())

    expect(await screen.findByText(/Attach your files again before you resubmit/)).toBeInTheDocument()
    expect(screen.queryByText("check.png")).not.toBeInTheDocument()
  })

  it("doesn't ask for the files again when sending again can't help", async () => {
    const user = userEvent.setup()
    mockPrepareUpload.mockResolvedValue({
      ok: true,
      data: { bucket: "registration-files", path: "volunteer-1/check.png", token: "t" },
    })
    mockRegister.mockResolvedValue({ ok: false, error: { type: "not-eligible" } })
    renderDetail({ questions: [question({ id: "q3", field_name: "Police check", field_type: "file" })] })

    await user.click(registerButton())
    await user.upload(screen.getByTestId("file-input-Police check"), new File(["png"], "check.png", { type: "image/png" }))
    await screen.findByText("check.png")
    await user.click(submitButton())

    expect(await screen.findByText(/You can't register for this event right now/)).toBeInTheDocument()
    expect(screen.queryByText(/Attach your files again/)).not.toBeInTheDocument()
  })

  it("links the attached documents for an approved volunteer", () => {
    renderDetail({
      registration: { id: "reg-1", status: "registered" },
      documents: [{ id: "doc-1", title: "Site map", file_size: 2048 }],
    })

    const list = screen.getByRole("list", { name: "Event documents" })
    expect(within(list).getByRole("link", { name: /Site map/ })).toHaveAttribute(
      "href",
      `/events/${testEvent().id}/documents/doc-1`
    )
  })

  it("shows the host, a mail button, the cover and the additional directions", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon")
    renderDetail({
      event: testEvent({
        host_name: "Food Bank Waterloo",
        cover_image_path: "org-1/cover.png",
        additional_directions: "Use the side door.",
      }),
      contactEmail: "hello@example.org",
    })

    expect(screen.getByText("Food Bank Waterloo")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Email Food Bank Waterloo" })).toHaveAttribute(
      "href",
      "mailto:hello@example.org"
    )
    expect(screen.getByText("Use the side door.")).toBeInTheDocument()
    expect(document.querySelector('img[data-slot="event-thumbnail"]')).toHaveAttribute(
      "src",
      "http://127.0.0.1:54321/storage/v1/object/public/event-covers/org-1/cover.png"
    )
    vi.unstubAllEnvs()
  })

  it("shows the Total Impact of an event that is over", () => {
    renderDetail({
      event: testEvent({ status: "completed" }),
      impact: { volunteers: 12, hours: 36 },
    })

    const impact = screen.getByRole("region", { name: "Total Impact" })
    expect(within(impact).getByText("12")).toBeInTheDocument()
    expect(within(impact).getByText("Volunteer hours gained")).toBeInTheDocument()
  })
})
