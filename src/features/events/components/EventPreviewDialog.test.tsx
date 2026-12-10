import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockResources } = vi.hoisted(() => ({ mockResources: vi.fn() }))
vi.mock("../api/actions", () => ({ getEventResourcesAction: mockResources }))

import { EventPreviewButton } from "./EventPreviewDialog"
import { NOW, testEvent } from "./testEvent"

const resources = {
  roles: [
    { id: "r1", name: "Driver", spots: 2, filled: 1 },
    { id: "r2", name: "Greeter", spots: null, filled: 0 },
  ],
  documents: [{ id: "d1", title: "Parking map", extension: "pdf", fileSize: 2.4 * 1024 * 1024 }],
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon")
  mockResources.mockResolvedValue({ ok: true, data: { roles: [], documents: [], series: null } })
})

describe("EventPreviewButton", () => {
  it("shows staff what volunteers see about the event", async () => {
    const user = userEvent.setup()
    render(
      <EventPreviewButton
        event={testEvent({
          starts_at: "2026-11-21T23:00:00.000Z",
          ends_at: "2026-11-22T01:00:00.000Z",
          registration_deadline: "2026-11-20T23:00:00.000Z",
        })}
        now={NOW}
      />
    )
    await user.click(screen.getByRole("button", { name: "View Event" }))
    const dialog = await screen.findByRole("dialog", { name: "View Event" })

    expect(within(dialog).getByRole("heading", { name: "Community Food Pantry Sort" })).toBeInTheDocument()
    expect(within(dialog).getByText("Food security")).toBeInTheDocument()
    expect(within(dialog).getByText("7 / 40 registered")).toBeInTheDocument()
    expect(within(dialog).getByText("Saturday, Nov 21, 2026, 6:00–8:00 PM EST")).toBeInTheDocument()
    expect(within(dialog).getByText("Nov 20, 2026, 6:00 PM")).toBeInTheDocument()
    expect(within(dialog).getByText("Sort and pack donated groceries.")).toBeInTheDocument()
    expect(within(dialog).getByRole("heading", { name: "Requirements" })).toBeInTheDocument()
  })

  it("says sign-ups close at the start when there is no registration end", async () => {
    const user = userEvent.setup()
    render(<EventPreviewButton event={testEvent({ requirements: null })} now={NOW} />)
    await user.click(screen.getByRole("button", { name: "View Event" }))
    const dialog = await screen.findByRole("dialog", { name: "View Event" })
    expect(within(dialog).getByText("When the event starts")).toBeInTheDocument()
    expect(within(dialog).queryByRole("heading", { name: "Requirements" })).not.toBeInTheDocument()
  })

  it("shows the cover, host, directions, roles and documents", async () => {
    const user = userEvent.setup()
    const event = testEvent({
      cover_image_path: "org-1/cover.png",
      host_name: "City of Mississauga",
      additional_directions: "Enter by the side door.",
    })
    render(<EventPreviewButton event={event} now={NOW} resources={resources} />)
    await user.click(screen.getByRole("button", { name: "View Event" }))
    const dialog = await screen.findByRole("dialog", { name: "View Event" })

    expect(dialog.querySelector("img[data-slot='event-thumbnail']")).toHaveAttribute(
      "src",
      "http://127.0.0.1:54321/storage/v1/object/public/event-covers/org-1/cover.png"
    )
    expect(within(dialog).getByText("Hosted by City of Mississauga")).toBeInTheDocument()
    const directions = within(dialog).getByRole("region", { name: "Additional directions" })
    expect(within(directions).getByText("Enter by the side door.")).toBeInTheDocument()
    const roles = within(dialog).getByRole("region", { name: "Roles" })
    expect(within(roles).getByText("Driver")).toBeInTheDocument()
    expect(within(roles).getByText("2 spots")).toBeInTheDocument()
    expect(within(roles).getByText("No limit")).toBeInTheDocument()
    const documents = within(dialog).getByRole("region", { name: "Documents" })
    expect(within(documents).getByRole("link", { name: /Parking map/ })).toHaveAttribute(
      "href",
      `/admin/events/${event.id}/documents/d1`
    )
    expect(within(documents).getByText("PDF · 2.4 MB")).toBeInTheDocument()
    expect(mockResources).not.toHaveBeenCalled()
  })

  it("loads the roles and documents when the page didn't pass them", async () => {
    mockResources.mockResolvedValue({ ok: true, data: { ...resources, series: null } })
    const user = userEvent.setup()
    const event = testEvent()
    render(<EventPreviewButton event={event} now={NOW} />)
    await user.click(screen.getByRole("button", { name: "View Event" }))
    const dialog = await screen.findByRole("dialog", { name: "View Event" })

    expect(await within(dialog).findByRole("region", { name: "Roles" })).toBeInTheDocument()
    expect(mockResources).toHaveBeenCalledWith(event.id)
    expect(within(dialog).queryByText("Hosted by", { exact: false })).not.toBeInTheDocument()
  })

  it("says when the roles and documents couldn't be loaded", async () => {
    mockResources.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    const user = userEvent.setup()
    render(<EventPreviewButton event={testEvent()} now={NOW} />)
    await user.click(screen.getByRole("button", { name: "View Event" }))
    expect(await screen.findByText("Roles and documents couldn't be loaded. Close this and try again.")).toBeInTheDocument()
  })
})

