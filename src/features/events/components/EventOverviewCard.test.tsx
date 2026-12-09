import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { EventRegistration } from "../api/eventRegistrations"
import { EventOverviewCard } from "./EventOverviewCard"

const mockSetAttendance = vi.fn()
const mockRefresh = vi.fn()

vi.mock("../api/actions", () => ({
  setAttendanceAction: (...args: unknown[]) => mockSetAttendance(...args),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

function registration(id: string, first: string, overrides: Partial<EventRegistration> = {}): EventRegistration {
  return {
    id,
    event_id: "e1",
    status: "registered",
    attendance_status: null,
    custom_responses: null,
    created_at: "2026-11-10T15:00:00.000Z",
    updated_at: "2026-11-10T15:00:00.000Z",
    volunteer: { id: `v-${id}`, user: { first_name: first, last_name: "Chen", email: `${first.toLowerCase()}@example.com` } },
    ...overrides,
  } as EventRegistration
}

const event = { id: "e1", title: "Pantry Sort", status: "published" as const, capacity: 6 }
const registrations = [
  registration("r1", "Morgan"),
  registration("r2", "Diana", { attendance_status: "attended" }),
  registration("r3", "Casey", { status: "cancelled" }),
]

beforeEach(() => {
  vi.clearAllMocks()
  mockSetAttendance.mockResolvedValue({ ok: true, data: null })
})

describe("EventOverviewCard", () => {
  it("counts active sign-ups against capacity and lists everyone on the Volunteers tab", () => {
    render(<EventOverviewCard event={event} registrations={registrations} started={false} />)
    expect(screen.getByText("Volunteers registered")).toBeInTheDocument()
    expect(screen.getByText("2/6")).toBeInTheDocument()

    expect(screen.getByRole("link", { name: "Morgan Chen" })).toHaveAttribute("href", "/admin/volunteers/v-r1")
    expect(screen.getByText("casey@example.com")).toBeInTheDocument()
    expect(screen.getByText("Cancelled")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Edit Event" })).toHaveAttribute("href", "/admin/events/e1/edit")
  })

  it("shows only the count when there is no capacity", () => {
    render(<EventOverviewCard event={{ ...event, capacity: null }} registrations={registrations} started={false} />)
    expect(screen.getByText("2")).toBeInTheDocument()
  })

  it("holds attendance until the event starts", async () => {
    const user = userEvent.setup()
    render(<EventOverviewCard event={event} registrations={registrations} started={false} />)
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    expect(screen.getByText("Attendance can be recorded once the event starts.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Attended" })).not.toBeInTheDocument()
  })

  it("records attendance for registered volunteers once started", async () => {
    const user = userEvent.setup()
    render(<EventOverviewCard event={event} registrations={registrations} started />)
    await user.click(screen.getByRole("tab", { name: "Attendance" }))

    expect(screen.queryByText("Casey Chen")).not.toBeInTheDocument()
    const diana = screen.getByRole("group", { name: "Attendance for Diana Chen" })
    expect(within(diana).getByRole("button", { name: "Attended" })).toHaveAttribute("aria-pressed", "true")

    const morgan = screen.getByRole("group", { name: "Attendance for Morgan Chen" })
    await user.click(within(morgan).getByRole("button", { name: "No Show" }))
    expect(mockSetAttendance).toHaveBeenCalledWith("r1", "no_show")
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("shows why attendance couldn't be saved", async () => {
    mockSetAttendance.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    const user = userEvent.setup()
    render(<EventOverviewCard event={event} registrations={registrations} started />)
    await user.click(screen.getByRole("tab", { name: "Attendance" }))
    await user.click(within(screen.getByRole("group", { name: "Attendance for Morgan Chen" })).getByRole("button", { name: "Attended" }))
    expect(await screen.findByRole("alert")).toBeInTheDocument()
  })

  it("explains an empty roster, disables export, and hides Edit for a cancelled event", () => {
    render(<EventOverviewCard event={{ ...event, status: "cancelled" }} registrations={[]} started={false} />)
    expect(screen.getByText("No one has signed up yet.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled()
    expect(screen.queryByRole("link", { name: "Edit Event" })).not.toBeInTheDocument()
  })

  it("says so when sign-ups couldn't be loaded", () => {
    render(<EventOverviewCard event={event} registrations={null} started />)
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load sign-ups")
  })
})
