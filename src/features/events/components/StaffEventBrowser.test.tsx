import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { StaffEventBrowser } from "./StaffEventBrowser"
import { NOW, testEvent } from "./testEvent"

const events = [
  testEvent({ id: "nov", title: "Pantry Sort", starts_at: "2026-11-21T23:00:00.000Z", ends_at: "2026-11-22T01:00:00.000Z", capacity: 30, registration_count: 30 }),
  testEvent({ id: "dec", title: "Winter Gala", starts_at: "2026-12-05T23:00:00.000Z", ends_at: "2026-12-06T01:00:00.000Z", capacity: 30, registration_count: 18, location: null }),
  testEvent({ id: "draft", title: "Planning Night", status: "draft", starts_at: "2026-12-09T23:00:00.000Z", ends_at: "2026-12-10T01:00:00.000Z", capacity: null, registration_count: 0 }),
  testEvent({ id: "old", title: "Fall Cleanup", starts_at: "2026-10-03T22:00:00.000Z", ends_at: "2026-10-04T00:00:00.000Z" }),
]

function renderBrowser() {
  return render(<StaffEventBrowser events={events} now={NOW} />)
}

describe("StaffEventBrowser", () => {
  it("shows upcoming events as tiles grouped by month", () => {
    renderBrowser()
    expect(screen.getByRole("heading", { level: 1, name: "Events" })).toBeInTheDocument()

    const november = screen.getByRole("region", { name: "November" })
    expect(within(november).getByRole("heading", { name: "Pantry Sort" })).toBeInTheDocument()
    const december = screen.getByRole("region", { name: "December" })
    expect(within(december).getAllByRole("article")).toHaveLength(2)
    expect(screen.queryByText("Fall Cleanup")).not.toBeInTheDocument()
  })

  it("shows capacity, location and a link to manage each event", () => {
    renderBrowser()
    const full = screen.getByRole("article", { name: "Pantry Sort" })
    expect(within(full).getByText("30 / 30 registered")).toHaveAttribute("data-tone", "success")
    expect(within(full).getByRole("link", { name: "Manage Event: Pantry Sort" })).toHaveAttribute("href", "/admin/events/nov")
    expect(within(full).getByRole("link", { name: /in Google Maps/ })).toBeInTheDocument()

    const open = screen.getByRole("article", { name: "Winter Gala" })
    expect(within(open).getByText("18 / 30 registered")).toHaveAttribute("data-tone", "danger")
    expect(within(open).getByText("Location to be announced")).toBeInTheDocument()
  })

  it("marks events that aren't published and counts sign-ups without a limit", () => {
    renderBrowser()
    const draft = screen.getByRole("article", { name: "Planning Night" })
    expect(within(draft).getByText("Draft")).toBeInTheDocument()
    expect(within(draft).getByText("0 registered")).toBeInTheDocument()
    expect(within(screen.getByRole("article", { name: "Pantry Sort" })).queryByText("Published")).not.toBeInTheDocument()
  })

  it("moves ended events to the Past Events tab", async () => {
    const user = userEvent.setup()
    renderBrowser()
    await user.click(screen.getByRole("tab", { name: "Past Events" }))
    expect(screen.getByRole("article", { name: "Fall Cleanup" })).toBeInTheDocument()
    expect(screen.queryByText("Pantry Sort")).not.toBeInTheDocument()
  })

  it("filters by search and says when nothing matches", async () => {
    const user = userEvent.setup()
    renderBrowser()
    const search = screen.getByRole("searchbox", { name: "Search Events" })
    await user.type(search, "gala")
    expect(screen.getByRole("article", { name: "Winter Gala" })).toBeInTheDocument()
    expect(screen.queryByText("Pantry Sort")).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, "zzz")
    expect(screen.getByText("No events match “zzz”")).toBeInTheDocument()
    expect(screen.getByText("Try another title, place or category.")).toBeInTheDocument()
  })

  it("opens on the tab the address asks for and keeps the address in step", async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, "", "/admin/events?view=past")
    render(<StaffEventBrowser events={events} now={NOW} initialTab="past" />)
    expect(screen.getByRole("tab", { name: "Past Events" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("article", { name: "Fall Cleanup" })).toBeInTheDocument()

    await user.click(screen.getByRole("tab", { name: "Upcoming Events" }))
    expect(new URL(window.location.href).searchParams.get("view")).toBe("upcoming")
    expect(screen.getByRole("article", { name: "Pantry Sort" })).toBeInTheDocument()
  })

  it("says when a tab has no events", async () => {
    const user = userEvent.setup()
    render(<StaffEventBrowser events={[events[0]]} now={NOW} />)
    await user.click(screen.getByRole("tab", { name: "Past Events" }))
    expect(screen.getByText("No past events")).toBeInTheDocument()
  })

  it("switches to the list view", async () => {
    const user = userEvent.setup()
    renderBrowser()
    await user.click(screen.getByRole("button", { name: "List" }))
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("table")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Pantry Sort" })).toHaveAttribute("href", "/admin/events/nov")
    expect(screen.queryByRole("article")).not.toBeInTheDocument()
  })

  it("shows each event's cover and host on tiles and in the list", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon")
    const covered = testEvent({
      id: "cov",
      title: "Park Planting",
      starts_at: "2026-11-21T23:00:00.000Z",
      ends_at: "2026-11-22T01:00:00.000Z",
      cover_image_path: "org-1/cover.png",
      host_name: "City of Mississauga",
    })
    const user = userEvent.setup()
    render(<StaffEventBrowser events={[covered, events[1]]} now={NOW} />)
    const coverUrl = "http://127.0.0.1:54321/storage/v1/object/public/event-covers/org-1/cover.png"

    const tile = screen.getByRole("article", { name: "Park Planting" })
    expect(tile.querySelector("img[data-slot='event-thumbnail']")).toHaveAttribute("src", coverUrl)
    expect(within(tile).getByText("City of Mississauga")).toBeInTheDocument()
    // No cover: the placeholder tile.
    const plain = screen.getByRole("article", { name: "Winter Gala" })
    expect(plain.querySelector("img")).toBeNull()
    expect(plain.querySelector("[data-slot='event-thumbnail']")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "List" }))
    const row = screen.getByRole("link", { name: "Park Planting" }).closest("tr")!
    expect(row.querySelector("img[data-slot='event-thumbnail']")).toHaveAttribute("src", coverUrl)
    expect(within(row).getByText("City of Mississauga")).toBeInTheDocument()
    vi.unstubAllEnvs()
  })
})

