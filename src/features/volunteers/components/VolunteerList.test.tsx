import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { VolunteerWithUser } from "@/lib/adapters"
import { MOCK_VOLUNTEERS } from "@/lib/adapters/mock"

import { VolunteerList } from "./VolunteerList"

function volunteer(fields: Partial<VolunteerWithUser>): VolunteerWithUser {
  return { ...MOCK_VOLUNTEERS[0], user: null, availability: [], ...fields }
}

const volunteers: VolunteerWithUser[] = [
  volunteer({
    id: "v1",
    status: "approved",
    location: "Kitchener, ON",
    availability: [
      { weekday: "wednesday", shift: "morning" },
      { weekday: "monday", shift: "afternoon" },
    ],
    skills: ["Driving", "First aid"],
    created_at: "2026-10-01T12:00:00.000Z",
    user: { first_name: "Zara", last_name: "Ali", email: "zara@example.com" },
  }),
  volunteer({
    id: "v2",
    status: "pending",
    location: null,
    availability: [],
    skills: [],
    user: { first_name: "Maya", last_name: "Chen", email: "maya@example.com" },
  }),
  volunteer({ id: "v3", user: null, skills: [], availability: [] }),
]

function bodyRows() {
  return screen.getAllByRole("row").slice(1)
}

// The name cell also holds the initials avatar, so read the link, not the cell text.
function nameOf(row: HTMLElement) {
  return within(within(row).getAllByRole("cell")[0]).getByRole("link").textContent
}

describe("VolunteerList", () => {
  it("renders the volunteer columns", () => {
    render(<VolunteerList volunteers={volunteers} />)
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Name",
      "Email",
      "Status",
      "Location",
      "Date",
      "Open",
    ])
  })

  it("sorts by name and formats each field", () => {
    render(<VolunteerList volunteers={volunteers} />)
    const zara = bodyRows().find((r) => within(r).queryByText("Zara Ali"))!
    expect(nameOf(zara)).toBe("Zara Ali")
    expect(
      within(zara)
        .getAllByRole("cell")
        .slice(1, 5)
        .map((c) => c.textContent),
    ).toEqual(["zara@example.com", "Approved", "Kitchener, ON", "Oct 1, 2026"])
    // "—" (hidden user) sorts after letters.
    expect(bodyRows().map(nameOf)).toEqual(["Maya Chen", "Zara Ali", "—"])
  })

  it("shows each volunteer's initials beside their name", () => {
    render(<VolunteerList volunteers={volunteers} />)
    const zara = bodyRows().find((r) => within(r).queryByText("Zara Ali"))!
    expect(within(zara).getAllByRole("cell")[0]).toHaveTextContent("ZA")
  })

  it("still finds volunteers by the skills and availability it no longer shows", async () => {
    const user = userEvent.setup()
    render(<VolunteerList volunteers={volunteers} />)

    await user.type(screen.getByRole("searchbox", { name: "Search volunteers..." }), "first aid")
    expect(bodyRows().map(nameOf)).toEqual(["Zara Ali"])

    await user.clear(screen.getByRole("searchbox", { name: "Search volunteers..." }))
    await user.type(screen.getByRole("searchbox", { name: "Search volunteers..." }), "wed")
    expect(bodyRows().map(nameOf)).toEqual(["Zara Ali"])
  })

  it("links each name to the volunteer's profile", () => {
    render(<VolunteerList volunteers={volunteers} />)
    expect(screen.getByRole("link", { name: "Zara Ali" })).toHaveAttribute("href", "/admin/volunteers/v1")
    expect(screen.getByRole("link", { name: "—" })).toHaveAttribute("href", "/admin/volunteers/v3")
    expect(screen.getByRole("link", { name: "Open Zara Ali's profile" })).toHaveAttribute("href", "/admin/volunteers/v1")
  })

  it("shows placeholders for missing data", () => {
    render(<VolunteerList volunteers={volunteers} />)
    const maya = bodyRows().find((r) => within(r).queryByText("Maya Chen"))!
    expect(within(maya).getAllByRole("cell")[3]).toHaveTextContent("—")
  })

  it("shows the empty state with no volunteers", () => {
    render(<VolunteerList volunteers={[]} />)
    expect(screen.getByRole("cell", { name: "No records found" })).toBeInTheDocument()
  })
})
