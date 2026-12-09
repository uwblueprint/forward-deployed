import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EventForm } from "./EventForm"
import { testEvent } from "./testEvent"

const mockCreate = vi.fn()
const mockUpdate = vi.fn()
const mockChangeStatus = vi.fn()
const mockPush = vi.fn()

vi.mock("../api/actions", () => ({
  createEventAction: (...args: unknown[]) => mockCreate(...args),
  updateEventAction: (...args: unknown[]) => mockUpdate(...args),
  changeEventStatusAction: (...args: unknown[]) => mockChangeStatus(...args),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mockPush, refresh: vi.fn() }) }))

function fill(start = "2099-10-31", end = "2099-10-31") {
  fireEvent.change(screen.getByRole("textbox", { name: "Event Name" }), { target: { value: "Pantry Sort" } })
  fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: start } })
  fireEvent.change(screen.getByLabelText(/^Start time/), { target: { value: "18:00" } })
  fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: end } })
  fireEvent.change(screen.getByLabelText(/^End time/), { target: { value: "20:00" } })
}

beforeEach(() => {
  vi.clearAllMocks()
  mockCreate.mockResolvedValue({ ok: true, data: testEvent({ id: "new-1", status: "draft" }) })
  mockUpdate.mockResolvedValue({ ok: true, data: testEvent({ id: "e1" }) })
  mockChangeStatus.mockResolvedValue({ ok: true, data: testEvent({ id: "new-1" }) })
})

describe("EventForm", () => {
  it("saves a new event as a draft without publishing", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={["Food security"]} />)
    fill()
    await user.type(screen.getByLabelText("Event Capacity"), "30")
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/admin/events/new-1"))
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Pantry Sort",
        // 6 PM Eastern on Oct 31 is 22:00 UTC (daylight time).
        starts_at: "2099-10-31T22:00:00.000Z",
        ends_at: "2099-11-01T00:00:00.000Z",
        capacity: 30,
        registration_deadline: null,
      })
    )
    expect(mockChangeStatus).not.toHaveBeenCalled()
  })

  it("saves then publishes with Publish Event", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.click(screen.getByRole("button", { name: "Publish Event" }))

    await waitFor(() => expect(mockChangeStatus).toHaveBeenCalledWith("new-1", "published"))
    expect(mockPush).toHaveBeenCalledWith("/admin/events/new-1")
  })

  it("won't publish an event that starts in the past, and saves nothing", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill("2020-01-01", "2020-01-01")
    await user.click(screen.getByRole("button", { name: "Publish Event" }))

    expect(screen.getByText("Choose a start in the future to publish, or save it as a draft")).toBeInTheDocument()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("flags a missing date and a bad capacity before calling the server", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    await user.type(screen.getByLabelText("Event Capacity"), "1.5")
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))

    expect(screen.getByText("Enter a start date and time")).toBeInTheDocument()
    expect(screen.getByText("Enter a whole number, or leave it blank for no limit")).toBeInTheDocument()
    expect(screen.getByLabelText(/^Start date/)).toHaveAttribute("aria-invalid", "true")
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("shows the server's field errors", async () => {
    mockCreate.mockResolvedValue({ ok: false, error: { type: "validation", fieldErrors: { title: ["Enter a title"] } } })
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))

    expect(await screen.findByText("Enter a title")).toBeInTheDocument()
    expect(mockPush).not.toHaveBeenCalled()
  })

  it("edits an existing event with its values filled in", async () => {
    const user = userEvent.setup()
    render(<EventForm event={testEvent({ id: "e1" })} categories={[]} />)
    expect(screen.getByRole("textbox", { name: "Event Name" })).toHaveValue("Community Food Pantry Sort")
    expect(screen.getByLabelText(/^Start date/)).toHaveValue("2099-10-31")
    expect(screen.getByLabelText(/^Start time/)).toHaveValue("18:00")
    expect(screen.queryByRole("button", { name: "Publish Event" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("e1", expect.objectContaining({ capacity: 40 })))
    expect(mockPush).toHaveBeenCalledWith("/admin/events/e1")
  })
})
