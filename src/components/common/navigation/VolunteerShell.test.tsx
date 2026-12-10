import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { VOLUNTEER_NAV, VolunteerShell } from "./VolunteerShell"

const pathname = vi.hoisted(() => ({ current: "/dashboard" }))

vi.mock("next/navigation", () => ({
  usePathname: () => pathname.current,
}))

describe("VolunteerShell", () => {
  beforeEach(() => {
    pathname.current = "/dashboard"
  })

  it("links to Homepage and Events under Pages, with Settings pinned below", () => {
    render(
      <VolunteerShell>
        <p>Placeholder content</p>
      </VolunteerShell>
    )

    const items = [...VOLUNTEER_NAV.items, ...VOLUNTEER_NAV.utility]
    expect(items.map(({ label, href }) => [label, href])).toEqual([
      ["Homepage", "/dashboard"],
      ["Events", "/events"],
      ["Settings", "/profile"],
    ])
    const nav = screen.getByRole("navigation", { name: "Volunteer" })
    for (const item of items) {
      expect(within(nav).getByRole("link", { name: item.label })).toHaveAttribute("href", item.href)
    }
    expect(within(nav).getByRole("list", { name: "Pages" })).not.toContainElement(
      within(nav).getByRole("link", { name: "Settings" })
    )
    expect(screen.getByRole("main")).toHaveTextContent("Placeholder content")
  })

  it("has no staff action", () => {
    render(<VolunteerShell>x</VolunteerShell>)
    expect(screen.queryByRole("link", { name: "Create Event" })).toBeNull()
  })

  it("marks the current route link and names the top bar 'Home' on the homepage", () => {
    render(<VolunteerShell>x</VolunteerShell>)
    expect(screen.getByRole("banner")).toHaveTextContent("Home")
    expect(screen.getByRole("link", { name: "Homepage" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Events" })).not.toHaveAttribute("aria-current")
  })

  it("keeps a section active on nested routes without matching look-alike paths", () => {
    pathname.current = "/events/123"
    render(<VolunteerShell>x</VolunteerShell>)
    expect(screen.getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Homepage" })).not.toHaveAttribute("aria-current")
    expect(screen.getByRole("banner")).toHaveTextContent("Events")
  })

  it("marks the Settings utility link active on /profile", () => {
    pathname.current = "/profile"
    render(<VolunteerShell>x</VolunteerShell>)
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Homepage" })).not.toHaveAttribute("aria-current")
    expect(screen.getByRole("banner")).toHaveTextContent("Settings")
  })

  it("renders the account slot in the sidebar footer", () => {
    render(<VolunteerShell account={<p>Account probe</p>}>x</VolunteerShell>)
    expect(screen.getByText("Account probe")).toBeInTheDocument()
  })

  it("hides the desktop sidebar entirely when collapsed (offcanvas, no icon rail)", async () => {
    const user = userEvent.setup()
    render(<VolunteerShell>x</VolunteerShell>)

    const toggle = screen.getByRole("button", { name: "Collapse sidebar" })
    const sidebar = document.getElementById(toggle.getAttribute("aria-controls")!)!
    expect(sidebar).not.toHaveClass("invisible")

    await user.click(toggle)
    expect(sidebar).toHaveClass("invisible", "w-0")
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false")
  })

  it("opens the mobile drawer from the top bar's trailing menu button", async () => {
    const user = userEvent.setup()
    render(<VolunteerShell>x</VolunteerShell>)

    const open = screen.getByRole("button", { name: "Open navigation" })
    // Figma page-header Mobile: title first, menu button at the end.
    expect(screen.getByRole("banner").lastElementChild).toBe(open)
    await user.click(open)
    expect(open).toHaveAttribute("aria-expanded", "true")
    const drawer = await screen.findByRole("dialog")
    expect(within(drawer).getByRole("link", { name: "Events" })).toBeInTheDocument()
  })
})
