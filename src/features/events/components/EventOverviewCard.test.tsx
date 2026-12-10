import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { EventRegistration } from "../api/eventRegistrations"
import { EventOverviewCard } from "./EventOverviewCard"
import { NOW, testEvent } from "./testEvent"

const mockSetAttendance = vi.fn()
const mockSetAttendanceBulk = vi.fn()
const mockCancel = vi.fn()
const mockRefresh = vi.fn()
const mockToastSuccess = vi.fn()

vi.mock("../api/actions", () => ({
  setAttendanceAction: (...args: unknown[]) => mockSetAttendance(...args),
  setAttendanceBulkAction: (...args: unknown[]) => mockSetAttendanceBulk(...args),
  cancelRegistrationAction: (...args: unknown[]) => mockCancel(...args),
  getVolunteersToAddAction: vi.fn(() => new Promise(() => {})),
  addVolunteerToEventAction: vi.fn(),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))
vi.mock("@/components/ui/toast", () => ({
  toast: { success: (...args: unknown[]) => mockToastSuccess(...args), error: vi.fn() },
}))

function registration(id: string, first: string, overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {
    id,
    event_id: "e1",
    status: "registered",
    attendance_status: null,
    hours: null,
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

  it("offers sign-ups waiting for review as a filter only when there are some", async () => {
    const user = userEvent.setup()
    renderCard({ registrations: [...registrations, registration("r4", "Priya", { status: "pending" })] })
    await user.click(screen.getByRole("button", { name: "Filters, 1 of 3 sign-ups shown" }))
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Pending review" }))
    const priya = await screen.findByRole("button", { name: "Priya Chen" })
    expect(within(priya.closest("tr")!).getByText("Pending review")).toBeInTheDocument()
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

  it("shows the event's length as hours for attendees, or the hours set for them", async () => {
    const user = userEvent.setup()
    renderCard({
      started: true,
      registrations: [...registrations, registration("r5", "Ellis", { attendance_status: "attended", hours: 1.5 })],
    })
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    const row = (name: string) => screen.getByRole("button", { name: new RegExp(`^Attendance for ${name}`) }).closest("tr")!
    expect(within(row("Diana Chen")).getByText("2")).toBeInTheDocument()
    expect(within(row("Ellis Chen")).getByText("1.5")).toBeInTheDocument()
    expect(within(row("Morgan Chen")).getByText("None")).toBeInTheDocument()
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

  it("says so when sign-ups couldn't be loaded", () => {
    renderCard({ registrations: null, started: true })
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load sign-ups")
  })
})
