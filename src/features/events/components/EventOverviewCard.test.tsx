import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { EventRegistration } from "../api/eventRegistrations"
import { EventOverviewCard } from "./EventOverviewCard"
import { NOW, testEvent } from "./testEvent"

const mockSetAttendance = vi.fn()
const mockSetAttendanceBulk = vi.fn()
const mockCancel = vi.fn()
const mockSetHours = vi.fn()
const mockReview = vi.fn()
const mockSetRole = vi.fn()
const mockRefresh = vi.fn()
const mockToastSuccess = vi.fn()

vi.mock("../api/actions", () => ({
  setAttendanceAction: (...args: unknown[]) => mockSetAttendance(...args),
  setAttendanceBulkAction: (...args: unknown[]) => mockSetAttendanceBulk(...args),
  setAttendanceHoursAction: (...args: unknown[]) => mockSetHours(...args),
  cancelRegistrationAction: (...args: unknown[]) => mockCancel(...args),
  reviewRegistrationsAction: (...args: unknown[]) => mockReview(...args),
  setRegistrationRoleAction: (...args: unknown[]) => mockSetRole(...args),
  sendEventBlastAction: vi.fn(),
  getVolunteersToAddAction: vi.fn(() => new Promise(() => {})),
  addVolunteerToEventAction: vi.fn(),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))
vi.mock("@/components/ui/toast", () => ({
  toast: { success: (...args: unknown[]) => mockToastSuccess(...args), error: vi.fn(), info: vi.fn() },
}))

function registration(id: string, first: string, overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {
    id,
    event_id: "e1",
    status: "registered",
    attendance_status: null,
    hours: null,
    role_id: null,
    custom_responses: {},
    questions: [],
    created_at: "2026-11-10T15:00:00.000Z",
    updated_at: "2026-11-10T15:00:00.000Z",
    volunteer: { id: `v-${id}`, user: { first_name: first, last_name: "Chen", email: `${first.toLowerCase()}@example.com` } },
    ...overrides,
  } as EventRegistration
}

// Two hours long, so anyone marked attended gets 2 hours.
const event = testEvent({ id: "e1", title: "Pantry Sort", capacity: 6 })
const registrations = [
  registration("r1", "Morgan", {
    custom_responses: { q1: "Vegetarian" },
    questions: [{ id: "q1", field_name: "Dietary needs", field_type: "text", options: [], required: false }],
  }),
  registration("r2", "Diana", { attendance_status: "attended" }),
  registration("r3", "Casey", { status: "cancelled" }),
]

function renderCard(props: Partial<Parameters<typeof EventOverviewCard>[0]> = {}) {
  return render(<EventOverviewCard event={event} registrations={registrations} started={false} now={NOW} {...props} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSetAttendance.mockResolvedValue({ ok: true, data: null })
  mockSetAttendanceBulk.mockResolvedValue({ ok: true, data: { updated: 1 } })
  mockCancel.mockResolvedValue({ ok: true, data: null })
  mockSetHours.mockResolvedValue({ ok: true, data: null })
  mockReview.mockResolvedValue({ ok: true, data: { reviewed: ["r4"], failed: [] } })
  mockSetRole.mockResolvedValue({ ok: true, data: null })
})

describe("EventOverviewCard", () => {
  it("counts active sign-ups against capacity and offers View Event, Export, Edit Event and Add Volunteer", () => {
    renderCard()
    expect(screen.getByText("Volunteers registered")).toBeInTheDocument()
    expect(screen.getByText("2/6")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "View Event" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Export" })).toBeEnabled()
    expect(screen.getByRole("link", { name: "Edit Event" })).toHaveAttribute("href", "/admin/events/e1/edit")
    expect(screen.getByRole("button", { name: "Add Volunteer" })).toBeInTheDocument()
  })

  it("shows only the count when there is no capacity", () => {
    renderCard({ event: { ...event, capacity: null } })
    expect(screen.getByText("2")).toBeInTheDocument()
  })

  it("lists registered volunteers first and shows cancelled sign-ups through Filters", async () => {
    const user = userEvent.setup()
    renderCard()
    expect(screen.getByRole("button", { name: "Morgan Chen" })).toBeInTheDocument()
    expect(screen.getByText("diana@example.com")).toBeInTheDocument()
    expect(screen.queryByText("Casey Chen")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Filters, 1 of 2 sign-ups shown" }))
    // The menu opens on the next frame.
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Cancelled" }))
    expect(screen.queryByRole("menuitemcheckbox", { name: "Pending review" })).not.toBeInTheDocument()
    const casey = await screen.findByRole("button", { name: "Casey Chen" })
    expect(within(casey.closest("tr")!).getByText("Cancelled")).toBeInTheDocument()
  })

  it("has no review queue for an event without approval, a waitlist or anyone waiting", () => {
    renderCard()
    expect(screen.queryByRole("tab", { name: /Pending Review/ })).not.toBeInTheDocument()
    expect(screen.queryByText("Pending review")).not.toBeInTheDocument()
    expect(screen.queryByText("Waitlist")).not.toBeInTheDocument()
  })

  it("keeps sign-ups waiting for review in their own tab, counted beside the registered ones", async () => {
    const user = userEvent.setup()
    renderCard({
      event: { ...event, requires_approval: true, pending_count: 1 },
      registrations: [...registrations, registration("r4", "Priya", { status: "pending" })],
    })
    expect(screen.getByText("Pending review").parentElement).toHaveTextContent(/^Pending review1$/)
    // Waiting sign-ups aren't on the Volunteers tab, even through Filters.
    expect(screen.getByRole("button", { name: "Filters, 1 of 2 sign-ups shown" })).toBeInTheDocument()
    expect(screen.queryByText("Priya Chen")).not.toBeInTheDocument()

    await user.click(screen.getByRole("tab", { name: "Pending Review (1 waiting)" }))
    await user.click(await screen.findByRole("button", { name: "Actions for Priya Chen" }))
    await user.click(await screen.findByRole("menuitem", { name: "Accept" }))
    expect(mockReview).toHaveBeenCalledWith("e1", ["r4"], "accept")
    expect(mockToastSuccess).toHaveBeenCalledWith("Accepted Priya Chen.")
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("calls the queue a waitlist when the event doesn't require approval", () => {
    renderCard({ event: { ...event, waitlist_enabled: true, pending_count: 0 } })
    expect(screen.getByText("Waitlist")).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Pending Review (0 waiting)" })).toBeInTheDocument()
  })

  it("shows each sign-up's role and lets staff change it", async () => {
    const user = userEvent.setup()
    const roles = [
      { id: "role-1", name: "Setup", spots: 1, filled: 1 },
      { id: "role-2", name: "Greeter", spots: null, filled: 0 },
    ]
    renderCard({
      roles,
      registrations: [registration("r1", "Morgan", { role_id: "role-1" }), registration("r2", "Diana")],
    })
    expect(screen.getByRole("combobox", { name: "Role for Morgan Chen" })).toHaveTextContent("Setup")
    const diana = screen.getByRole("combobox", { name: "Role for Diana Chen" })
    expect(diana).toHaveTextContent("No role")

    await user.click(diana)
    expect(await screen.findByRole("option", { name: "Setup (full)" })).toHaveAttribute("aria-disabled", "true")
    await user.click(screen.getByRole("option", { name: "Greeter" }))
    expect(mockSetRole).toHaveBeenCalledWith("r2", "role-2")
    expect(screen.queryByRole("dialog", { name: "Registration details" })).not.toBeInTheDocument()
  })

  it("opens a volunteer's registration details with their answers", async () => {
    const user = userEvent.setup()
    renderCard()
    await user.click(screen.getByRole("button", { name: "Morgan Chen" }))
    const dialog = await screen.findByRole("dialog", { name: "Registration details" })
    expect(within(dialog).getByText("morgan@example.com")).toBeInTheDocument()
    expect(within(dialog).getByText("Tuesday, Nov 10, 2026")).toBeInTheDocument()
    expect(within(dialog).getByText("Dietary needs")).toBeInTheDocument()
    expect(within(dialog).getByText("Vegetarian")).toBeInTheDocument()
  })

  it("links to the volunteer's profile and cancels a sign-up from the row menu", async () => {
    const user = userEvent.setup()
    renderCard()
    await user.click(screen.getByRole("button", { name: "Actions for Morgan Chen" }))
    expect(await screen.findByRole("menuitem", { name: "View profile" })).toHaveAttribute("href", "/admin/volunteers/v-r1")
    await user.click(screen.getByRole("menuitem", { name: "Cancel sign-up" }))

    const dialog = await screen.findByRole("dialog", { name: "Cancel Morgan Chen's sign-up?" })
    await user.click(within(dialog).getByRole("button", { name: "Cancel sign-up" }))
    expect(mockCancel).toHaveBeenCalledWith("r1")
    expect(mockToastSuccess).toHaveBeenCalledWith("Morgan Chen's sign-up was cancelled.")
    expect(mockRefresh).toHaveBeenCalled()
    expect(screen.queryByRole("dialog", { name: "Registration details" })).not.toBeInTheDocument()
  })

  it("doesn't offer to cancel a sign-up that already has attendance", async () => {
    const user = userEvent.setup()
    renderCard()
    await user.click(screen.getByRole("button", { name: "Actions for Diana Chen" }))
    expect(await screen.findByRole("menuitem", { name: "View registration" })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Cancel sign-up" })).not.toBeInTheDocument()
  })

  it("holds attendance until the event starts", async () => {
    const user = userEvent.setup()
    renderCard()
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    expect(screen.getByText("Attendance can be recorded once the event starts.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Attendance for Morgan Chen: not recorded" })).toBeDisabled()
    expect(screen.queryByRole("checkbox", { name: "Select Morgan Chen" })).not.toBeInTheDocument()
  })

  it("records attendance from the status menu once started, without a way to clear it", async () => {
    const user = userEvent.setup()
    renderCard({ started: true })
    await user.click(screen.getByRole("tab", { name: "Attendance" }))

    expect(screen.queryByText("Casey Chen")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Attendance for Diana Chen: Attended" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Attendance for Morgan Chen: not recorded" }))
    expect((await screen.findAllByRole("menuitemradio")).map((item) => item.getAttribute("aria-label"))).toEqual([
      "Attended",
      "No Show",
    ])
    await user.click(screen.getByRole("menuitemradio", { name: "No Show" }))
    expect(mockSetAttendance).toHaveBeenCalledWith("r1", "no_show")
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("shows the event's length as hours for attendees, or the hours set for them, and totals them", async () => {
    const user = userEvent.setup()
    renderCard({
      started: true,
      registrations: [...registrations, registration("r5", "Ellis", { attendance_status: "attended", hours: 1.5 })],
    })
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    const diana = screen.getByRole("spinbutton", { name: "Hours for Diana Chen" })
    expect(diana).toHaveValue(null)
    expect(diana).toHaveAttribute("placeholder", "2")
    expect(diana).toHaveAccessibleDescription(/gets the event's length \(2 hours\)/)
    expect(screen.getByRole("spinbutton", { name: "Hours for Ellis Chen" })).toHaveValue(1.5)
    expect(screen.queryByRole("spinbutton", { name: "Hours for Morgan Chen" })).not.toBeInTheDocument()
    const morgan = screen.getByRole("button", { name: /^Attendance for Morgan Chen/ }).closest("tr")!
    expect(within(morgan).getByText("None")).toBeInTheDocument()
    expect(screen.getByText("3.5").closest("p")).toHaveTextContent("3.5 volunteer hours credited")
  })

  it("saves an attendee's hours when staff leave the field, and refuses hours out of range", async () => {
    const user = userEvent.setup()
    renderCard({ started: true })
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    const diana = screen.getByRole("spinbutton", { name: "Hours for Diana Chen" })

    await user.type(diana, "25")
    await user.tab()
    expect(mockSetHours).not.toHaveBeenCalled()
    expect(diana).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent("Diana Chen: Enter hours from 0 to 24")

    await user.clear(diana)
    await user.type(diana, "1.75{Enter}")
    expect(mockSetHours).toHaveBeenCalledTimes(1)
    expect(mockSetHours).toHaveBeenCalledWith("r2", 1.75)
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("marks several volunteers at once", async () => {
    const user = userEvent.setup()
    renderCard({ started: true })
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    await user.click(screen.getByRole("checkbox", { name: "Select Morgan Chen" }))
    await user.click(screen.getByRole("button", { name: "Mark Attended" }))
    expect(mockSetAttendanceBulk).toHaveBeenCalledWith("e1", ["r1"], "attended")
    expect(mockToastSuccess).toHaveBeenCalledWith("Marked 1 volunteer as attended.")
  })

  it("shows why attendance couldn't be saved", async () => {
    mockSetAttendance.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    const user = userEvent.setup()
    renderCard({ started: true })
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    await user.click(screen.getByRole("button", { name: "Attendance for Morgan Chen: not recorded" }))
    await user.click(await screen.findByRole("menuitemradio", { name: "Attended" }))
    expect(await screen.findByRole("alert")).toBeInTheDocument()
  })

  it("explains an empty roster, disables export, and hides Edit and Add Volunteer for a cancelled event", () => {
    renderCard({ event: { ...event, status: "cancelled" }, registrations: [] })
    expect(screen.getByText("No one has signed up yet.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled()
    expect(screen.queryByRole("link", { name: "Edit Event" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add Volunteer" })).not.toBeInTheDocument()
  })

  it("tells staff a draft takes sign-ups once published", () => {
    renderCard({ event: { ...event, status: "draft" }, registrations: [] })
    expect(screen.getByText("Volunteers can sign up once the event is published.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add Volunteer" })).not.toBeInTheDocument()
  })

  it("lists the blasts sent for the event and offers Send Blast", async () => {
    const user = userEvent.setup()
    const blast = {
      id: "b1",
      subject: "Parking update",
      body: "Use the north lot.",
      audience: "registered",
      created_at: "2026-11-12T15:00:00.000Z",
      sent_at: null,
      recipient_count: 2,
      delivery_status: "not_configured",
      error: null,
      sender: { first_name: "Sam", last_name: "Lee" },
    }
    renderCard({ blasts: [blast] as never })
    expect(screen.getAllByRole("button", { name: "Send Blast" })).toHaveLength(1)
    await user.click(screen.getByRole("tab", { name: "Blasts" }))
    expect(screen.getByRole("button", { name: "Parking update" })).toBeInTheDocument()
    expect(screen.getByText("Not emailed")).toBeInTheDocument()
    expect(screen.getByText("by Sam Lee")).toBeInTheDocument()
  })

  it("says so when sign-ups couldn't be loaded", () => {
    renderCard({ registrations: null, started: true })
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load sign-ups")
  })
})
