import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EMPTY_EVENT_FILTERS } from "../utils/eventFilters"
import { EventFilters } from "./EventFilters"

const mockReplace = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/events",
}))

const categories = ["Environment", "Food security"]
const locations = ["Sunny Beach, Oceanfront Park", "Town Square, 456 Music Way"]

// A Thursday: its week runs Monday Nov 16 to Sunday Nov 22.
const today = "2026-11-19"

function renderFilters(values = EMPTY_EVENT_FILTERS, props: { keep?: Record<string, string>; showDate?: boolean } = {}) {
  return render(<EventFilters values={values} categories={categories} locations={locations} today={today} {...props} />)
}

beforeEach(() => {
  mockReplace.mockReset()
})

describe("EventFilters", () => {
  it("searches by name after the user stops typing", async () => {
    const user = userEvent.setup()
    renderFilters()

    await user.type(screen.getByRole("searchbox", { name: "Search events by name" }), "beach")

    await vi.waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/events?q=beach", { scroll: false }))
    expect(mockReplace).toHaveBeenCalledTimes(1)
  })

  it("keeps newer typing when an older search response lands", async () => {
    const user = userEvent.setup()
    const { rerender } = renderFilters()
    const box = screen.getByRole("searchbox", { name: "Search events by name" })

    await user.type(box, "a")
    await vi.waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith("/events?q=a", { scroll: false }))
    await user.type(box, "b")
    await vi.waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith("/events?q=ab", { scroll: false }))

    // The slow "a" response arrives after "ab" was sent: the box must keep "ab".
    rerender(
      <EventFilters values={{ ...EMPTY_EVENT_FILTERS, q: "a" }} categories={categories} locations={locations} today={today} />
    )
    expect(box).toHaveValue("ab")
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(mockReplace).toHaveBeenLastCalledWith("/events?q=ab", { scroll: false })

    // A URL change we never made (back/forward) still updates the box.
    rerender(
      <EventFilters values={{ ...EMPTY_EVENT_FILTERS, q: "lake" }} categories={categories} locations={locations} today={today} />
    )
    expect(box).toHaveValue("lake")
  })

  it("filters by category, keeping the other filters", async () => {
    const user = userEvent.setup()
    renderFilters({ ...EMPTY_EVENT_FILTERS, q: "beach" })

    await user.click(screen.getByRole("combobox", { name: "Category" }))
    await user.click(await screen.findByRole("option", { name: "Environment" }))

    expect(mockReplace).toHaveBeenCalledWith("/events?q=beach&category=Environment", { scroll: false })
  })

  it("filters by a known location or a typed one", async () => {
    const user = userEvent.setup()
    renderFilters()

    await user.click(screen.getByRole("button", { name: "Location" }))
    await user.type(await screen.findByRole("textbox", { name: "Search locations" }), "sunny")
    expect(screen.queryByRole("button", { name: "Town Square, 456 Music Way" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Sunny Beach, Oceanfront Park" }))

    expect(mockReplace).toHaveBeenLastCalledWith("/events?location=Sunny+Beach%2C+Oceanfront+Park", {
      scroll: false,
    })

    // The trigger shows the chosen location right away, before the page reloads.
    await user.click(screen.getByRole("button", { name: "Sunny Beach, Oceanfront Park" }))
    await user.type(await screen.findByRole("textbox", { name: "Search locations" }), "Kitchener{Enter}")

    expect(mockReplace).toHaveBeenLastCalledWith("/events?location=Kitchener", { scroll: false })
  })

  it("filters by this week or this month", async () => {
    const user = userEvent.setup()
    renderFilters()

    await user.click(screen.getByRole("button", { name: "Date" }))
    await user.click(await screen.findByRole("button", { name: "This week Nov 16 - Nov 22" }))
    expect(mockReplace).toHaveBeenLastCalledWith("/events?from=2026-11-16&to=2026-11-22", { scroll: false })

    // Applying closes the menu; the button now reads the range.
    await user.click(screen.getByRole("button", { name: "Nov 16 → Nov 22" }))
    expect(await screen.findByRole("button", { name: "This week Nov 16 - Nov 22" })).toHaveAttribute("aria-pressed", "true")
    await user.click(screen.getByRole("button", { name: "This month" }))
    expect(mockReplace).toHaveBeenLastCalledWith("/events?from=2026-11-01&to=2026-11-30", { scroll: false })
  })

  it("picks a specific date range from the month", async () => {
    const user = userEvent.setup()
    renderFilters()

    await user.click(screen.getByRole("button", { name: "Date" }))
    const toggle = await screen.findByRole("button", { name: "Specific date range" })
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    await user.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "true")

    const month = screen.getByRole("grid", { name: "November 2026" })
    // The second day picked can come first; the range still runs forward.
    await user.click(within(month).getByRole("button", { name: "Sunday, November 22, 2026" }))
    expect(mockReplace).not.toHaveBeenCalled()
    await user.click(within(month).getByRole("button", { name: "Tuesday, November 17, 2026" }))

    expect(mockReplace).toHaveBeenLastCalledWith("/events?from=2026-11-17&to=2026-11-22", { scroll: false })
  })

  it("clears the dates on their own", async () => {
    const user = userEvent.setup()
    renderFilters({ ...EMPTY_EVENT_FILTERS, q: "beach", from: "2026-11-17", to: "2026-11-22" })

    await user.click(screen.getByRole("button", { name: "Nov 17 → Nov 22" }))
    await user.click(await screen.findByRole("button", { name: "Clear dates" }))

    expect(mockReplace).toHaveBeenLastCalledWith("/events?q=beach", { scroll: false })
  })

  it("keeps the page's tab and view in every filter URL", async () => {
    const user = userEvent.setup()
    renderFilters(EMPTY_EVENT_FILTERS, { keep: { view: "calendar", month: "2026-12" }, showDate: false })

    expect(screen.queryByRole("button", { name: "Date" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("combobox", { name: "Category" }))
    await user.click(await screen.findByRole("option", { name: "Environment" }))

    expect(mockReplace).toHaveBeenCalledWith("/events?view=calendar&month=2026-12&category=Environment", {
      scroll: false,
    })
  })

  it("shows the active filters and clears them all", async () => {
    const user = userEvent.setup()
    renderFilters({ q: "beach", category: "Environment", location: "Waterloo", from: "2026-11-20", to: "2026-11-22" })

    expect(screen.getByRole("searchbox", { name: "Search events by name" })).toHaveValue("beach")
    expect(screen.getByRole("button", { name: "Nov 20 → Nov 22" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Waterloo" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Clear filters" }))

    expect(mockReplace).toHaveBeenCalledWith("/events", { scroll: false })
    expect(screen.getByRole("searchbox", { name: "Search events by name" })).toHaveValue("")
  })
})
