import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { CustomField } from "@/lib/customFieldAnswers"

import { toast } from "@/components/ui/toast"

import { cancelRegistrationAction, registerForEventAction } from "../api/actions"
import type { EventDetails } from "../api/eventDetails"
import { EventDetail } from "./EventDetail"
import { NOW, testEvent } from "./testEvent"

// The real actions need a Next.js request context; mock the server boundary.
vi.mock("../api/actions", () => ({
  registerForEventAction: vi.fn(),
  cancelRegistrationAction: vi.fn(),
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
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1" } })
    renderDetail()

    await user.click(registerButton())

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {})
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
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1" } })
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

    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, { q1: "To help out", q2: "M" })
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

  it("blocks a pending volunteer from registering and says why", () => {
    renderDetail({ volunteerStatus: "pending" })

    expect(registerButton()).toBeDisabled()
    expect(screen.getByText("Not eligible")).toBeInTheDocument()
    expect(screen.getByText(/application is still under review/)).toBeInTheDocument()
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
    mockRegister.mockResolvedValue({ ok: true, data: { id: "reg-1" } })
    renderDetail({ questions, registration: { id: "reg-1", status: "cancelled" } })

    await user.click(registerButton())

    expect(screen.queryByRole("heading", { name: "Registration" })).not.toBeInTheDocument()
    expect(mockRegister).toHaveBeenCalledWith(testEvent().id, {})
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
