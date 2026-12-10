import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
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
  fireEvent.change(screen.getByRole("textbox", { name: "Location" }), { target: { value: "Eastside Hub" } })
  fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: start } })
  fireEvent.change(screen.getByLabelText(/^Start time/), { target: { value: "18:00" } })
  fireEvent.change(screen.getByLabelText(/^End date/), { target: { value: end } })
  fireEvent.change(screen.getByLabelText(/^End time/), { target: { value: "20:00" } })
}

async function setCapacity(user: ReturnType<typeof userEvent.setup>, capacity: string) {
  await user.click(screen.getByRole("button", { name: /^Event Capacity/ }))
  const dialog = await screen.findByRole("dialog", { name: "Event Capacity" })
  await user.click(within(dialog).getByRole("switch", { name: "Limit Event Capacity" }))
  await user.type(within(dialog).getByRole("textbox", { name: "Event Capacity" }), capacity)
  await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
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
    await setCapacity(user, "30")
    expect(screen.getByRole("button", { name: /^Event Capacity/ })).toHaveTextContent("Up to 30 volunteers")
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/admin/events/new-1"))
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Pantry Sort",
        location: "Eastside Hub",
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

  it("flags a missing name, date and location before calling the server", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))

    expect(screen.getByText("Enter a title")).toBeInTheDocument()
    expect(screen.getByText("Enter a start date and time")).toBeInTheDocument()
    expect(screen.getByText("Enter a location")).toBeInTheDocument()
    expect(screen.getByLabelText(/^Start date/)).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("textbox", { name: "Location" })).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("alert")).toHaveTextContent("Check the highlighted fields.")
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("only accepts a whole-number capacity, and lifts the limit when switched off", async () => {
    const user = userEvent.setup()
    render(<EventForm event={testEvent({ id: "e1" })} categories={[]} />)
    expect(screen.getByRole("button", { name: /^Event Capacity/ })).toHaveTextContent("Up to 40 volunteers")

    await user.click(screen.getByRole("button", { name: /^Event Capacity/ }))
    let dialog = await screen.findByRole("dialog", { name: "Event Capacity" })
    const input = within(dialog).getByRole("textbox", { name: "Event Capacity" })
    await user.clear(input)
    await user.type(input, "1.5")
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(within(dialog).getByText("Enter a whole number of at least 1")).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Discard Changes" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.getByRole("button", { name: /^Event Capacity/ })).toHaveTextContent("Up to 40 volunteers")

    await user.click(screen.getByRole("button", { name: /^Event Capacity/ }))
    dialog = await screen.findByRole("dialog", { name: "Event Capacity" })
    await user.click(within(dialog).getByRole("switch", { name: "Limit Event Capacity" }))
    expect(within(dialog).getByRole("textbox", { name: "Event Capacity" })).toBeDisabled()
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("button", { name: /^Event Capacity/ })).toHaveTextContent("No limit")

    await user.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("e1", expect.objectContaining({ capacity: null })))
  })

  it("sets when registration closes in the Registration dialog, not after the start", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    expect(screen.getByRole("button", { name: /^Registration/ })).toHaveTextContent("Closes when the event starts")

    await user.click(screen.getByRole("button", { name: /^Registration/ }))
    const dialog = await screen.findByRole("dialog", { name: "Registration" })
    fireEvent.change(within(dialog).getByLabelText(/^Registration end date/), { target: { value: "2099-11-01" } })
    fireEvent.change(within(dialog).getByLabelText(/^Registration end time/), { target: { value: "09:00" } })
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(within(dialog).getByText("Registration can't close after the event starts")).toBeInTheDocument()

    fireEvent.change(within(dialog).getByLabelText(/^Registration end date/), { target: { value: "2099-10-30" } })
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("button", { name: /^Registration/ })).toHaveTextContent("Closes Oct 30, 2099, 9:00 AM")

    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        // 9 AM Eastern daylight time.
        expect.objectContaining({ registration_deadline: "2099-10-30T13:00:00.000Z" })
      )
    )
  })

  it("flags a registration end left after a start that moved earlier", async () => {
    const user = userEvent.setup()
    render(
      <EventForm
        event={testEvent({ id: "e1", registration_deadline: "2099-10-31T20:00:00.000Z" })}
        categories={[]}
      />
    )
    fireEvent.change(screen.getByLabelText(/^Start date/), { target: { value: "2099-10-30" } })
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(screen.getByText("Registration can't close after the event starts")).toBeInTheDocument()
    expect(mockUpdate).not.toHaveBeenCalled()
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
