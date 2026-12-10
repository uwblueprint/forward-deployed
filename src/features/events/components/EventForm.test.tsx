import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EventForm } from "./EventForm"
import { testEvent } from "./testEvent"

const mockCreate = vi.fn()
const mockUpdate = vi.fn()
const mockChangeStatus = vi.fn()
const mockPublishSeries = vi.fn()
const mockPush = vi.fn()
const { mockUpload, mockToastError } = vi.hoisted(() => ({ mockUpload: vi.fn(), mockToastError: vi.fn() }))

vi.mock("../api/actions", () => ({
  createEventAction: (...args: unknown[]) => mockCreate(...args),
  updateEventAction: (...args: unknown[]) => mockUpdate(...args),
  changeEventStatusAction: (...args: unknown[]) => mockChangeStatus(...args),
  publishEventSeriesAction: (...args: unknown[]) => mockPublishSeries(...args),
}))
vi.mock("./eventFileUpload", () => ({ uploadEventFile: mockUpload, discardUpload: vi.fn() }))
vi.mock("@/components/ui/toast", () => ({ toast: Object.assign(vi.fn(), { error: mockToastError }) }))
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
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon")
  mockPublishSeries.mockResolvedValue({ ok: true, data: { published: 3 } })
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

  it("saves the host, directions, approval and an over-capacity waitlist", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    fireEvent.change(screen.getByRole("textbox", { name: "Host" }), { target: { value: "City of Mississauga" } })
    fireEvent.change(screen.getByRole("textbox", { name: "Additional Directions" }), {
      target: { value: "Use the side door" },
    })
    await user.click(screen.getByRole("switch", { name: "Require Approval" }))

    await user.click(screen.getByRole("button", { name: /^Event Capacity/ }))
    const dialog = await screen.findByRole("dialog", { name: "Event Capacity" })
    expect(within(dialog).getByRole("switch", { name: "Over Capacity Waitlist" })).toHaveAttribute("aria-disabled", "true")
    await user.click(within(dialog).getByRole("switch", { name: "Limit Event Capacity" }))
    await user.type(within(dialog).getByRole("textbox", { name: "Event Capacity" }), "12")
    await user.click(within(dialog).getByRole("switch", { name: "Over Capacity Waitlist" }))
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(screen.getByRole("button", { name: /^Event Capacity/ })).toHaveTextContent(
      "Up to 12 volunteers, then a waitlist"
    )

    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          host_name: "City of Mississauga",
          additional_directions: "Use the side door",
          requires_approval: true,
          capacity: 12,
          waitlist_enabled: true,
          cover_image_path: null,
          waiver_path: null,
          repeat: null,
          questions: [],
          roles: [],
          documents: [],
        })
      )
    )
  })

  it("creates a weekly series and publishes all of it", async () => {
    mockCreate.mockResolvedValue({ ok: true, data: testEvent({ id: "new-1", series_id: "s1" }) })
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.click(screen.getByRole("combobox", { name: "Repeats" }))
    await user.click(await screen.findByRole("option", { name: "Weekly" }))
    const count = screen.getByRole("textbox", { name: "Number of events" })
    await user.clear(count)
    await user.type(count, "3")
    expect(screen.getByText(/Creates 3 events, the last on/)).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Publish Event" }))
    await waitFor(() => expect(mockPublishSeries).toHaveBeenCalledWith("s1"))
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ repeat: { frequency: "weekly", count: 3 } }))
    expect(mockChangeStatus).not.toHaveBeenCalled()
    expect(mockPush).toHaveBeenCalledWith("/admin/events/new-1")
  })

  it("won't save a series that is too long", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.click(screen.getByRole("combobox", { name: "Repeats" }))
    await user.click(await screen.findByRole("option", { name: "Daily" }))
    const count = screen.getByRole("textbox", { name: "Number of events" })
    await user.clear(count)
    await user.type(count, "60")
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))

    expect(screen.getByText("Enter a number of events from 2 to 52")).toBeInTheDocument()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("adds roles as rows and flags a repeated one", async () => {
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.click(screen.getByRole("button", { name: "Add role" }))
    await user.type(screen.getByRole("textbox", { name: "Role 1 name" }), "Driver")
    await user.type(screen.getByRole("textbox", { name: "Role 1 spots" }), "2")
    await user.click(screen.getByRole("button", { name: "Add role" }))
    await user.type(screen.getByRole("textbox", { name: "Role 2 name" }), "driver")
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    expect(screen.getByText("Each role can only appear once")).toBeInTheDocument()
    expect(mockCreate).not.toHaveBeenCalled()

    await user.clear(screen.getByRole("textbox", { name: "Role 2 name" }))
    await user.type(screen.getByRole("textbox", { name: "Role 2 name" }), "Greeter")
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          roles: [
            { name: "Driver", spots: 2 },
            { name: "Greeter", spots: null },
          ],
        })
      )
    )
  })

  it("adds the event's own registration questions in the Registration dialog", async () => {
    const user = userEvent.setup()
    render(
      <EventForm
        categories={[]}
        questions={{
          organization: [
            {
              id: "q-org",
              eventId: null,
              fieldName: "Emergency contact",
              fieldType: "text",
              required: true,
              options: [],
              description: null,
              position: 0,
            },
          ],
          event: [],
        }}
      />
    )
    fill()
    await user.click(screen.getByRole("button", { name: /^Registration/ }))
    const dialog = await screen.findByRole("dialog", { name: "Registration" })
    expect(within(dialog).getByText("Emergency contact")).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Add question" }))
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    expect(within(dialog).getByText("Enter the question")).toBeInTheDocument()

    await user.type(within(dialog).getByRole("textbox", { name: "Question 1" }), "Upload your certificate")
    await user.click(within(dialog).getByRole("combobox", { name: "Question 1 type" }))
    await user.click(await screen.findByRole("option", { name: "File upload" }))
    await user.click(within(dialog).getByRole("switch", { name: "Required" }))
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.getByRole("button", { name: /^Registration/ })).toHaveTextContent("1 question")

    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          questions: [
            { fieldName: "Upload your certificate", fieldType: "file", required: true, description: "", options: [] },
          ],
        })
      )
    )
  })

  it("uploads a cover and saves its path", async () => {
    mockUpload.mockResolvedValue({ ok: true, path: "org-1/cover.png" })
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.upload(screen.getByLabelText("Cover image file"), new File(["x"], "cover.png", { type: "image/png" }))
    expect(await screen.findByRole("img", { name: "Event cover" })).toHaveAttribute(
      "src",
      "http://127.0.0.1:54321/storage/v1/object/public/event-covers/org-1/cover.png"
    )
    expect(mockUpload).toHaveBeenCalledWith("cover", expect.any(File))

    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ cover_image_path: "org-1/cover.png" }))
    )
  })

  it("says what didn't save when the event did", async () => {
    mockCreate.mockResolvedValue({ ok: true, data: { ...testEvent({ id: "new-1" }), unsavedParts: ["roles", "documents"] } })
    const user = userEvent.setup()
    render(<EventForm categories={[]} />)
    fill()
    await user.click(screen.getByRole("button", { name: "Save as Draft" }))
    await waitFor(() =>
      expect(mockToastError).toHaveBeenCalledWith(
        "The event was saved, but its roles and documents weren't.",
        expect.objectContaining({ description: "Open Edit Event to add them again." })
      )
    )
    expect(mockPush).toHaveBeenCalledWith("/admin/events/new-1")
  })

  it("edits one date of a series and sends only the lists that changed", async () => {
    const user = userEvent.setup()
    render(
      <EventForm
        event={testEvent({ id: "e1", series_id: "s1", host_name: "City of Mississauga" })}
        categories={[]}
        resources={{
          roles: [{ id: "r1", name: "Driver", spots: 2, filled: 1 }],
          documents: [{ id: "d1", title: "Parking map", extension: "pdf", fileSize: 2048 }],
          series: {
            frequency: "weekly",
            untilDate: null,
            occurrenceCount: 4,
            position: 2,
            total: 4,
            previous: null,
            next: null,
          },
        }}
      />
    )
    expect(screen.getByText("Part of a repeating series")).toBeInTheDocument()
    expect(screen.getByText("Weekly, date 2 of 4. Changes here apply to this date only.")).toBeInTheDocument()
    expect(screen.queryByRole("combobox", { name: "Repeats" })).not.toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Host" })).toHaveValue("City of Mississauga")
    expect(screen.getByRole("textbox", { name: "Role 1 name" })).toHaveValue("Driver")
    expect(screen.getByText(/1 volunteer has this role/)).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Document 1 title" })).toHaveValue("Parking map")
    expect(screen.getByText("PDF · 2 KB")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Parking map (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/events/e1/documents/d1"
    )

    await user.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    let sent = mockUpdate.mock.calls[0][1]
    expect(sent).not.toHaveProperty("roles")
    expect(sent).not.toHaveProperty("documents")
    expect(sent).not.toHaveProperty("questions")
    expect(sent).not.toHaveProperty("repeat")

    mockUpdate.mockClear()
    await user.click(screen.getByRole("button", { name: "Remove Parking map" }))
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled())
    sent = mockUpdate.mock.calls[0][1]
    expect(sent.documents).toEqual([])
    expect(sent).not.toHaveProperty("roles")
  })
})

