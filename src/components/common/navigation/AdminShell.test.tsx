import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
  AdminShell,
  DEFAULT_ADMIN_NAV_ITEMS,
  DEFAULT_ADMIN_UTILITY_NAV_ITEMS,
} from "./AdminShell"

const { mockPathname } = vi.hoisted(() => ({ mockPathname: vi.fn(() => "/admin/dashboard") }))

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
}))

describe("AdminShell", () => {
  it("renders nav links and children in the main area", () => {
    render(
      <AdminShell isAdmin>
        <p>Placeholder content</p>
      </AdminShell>
    )

    const nav = screen.getByRole("navigation", { name: "Admin" })
    for (const item of [...DEFAULT_ADMIN_NAV_ITEMS, ...DEFAULT_ADMIN_UTILITY_NAV_ITEMS]) {
      expect(screen.getByRole("link", { name: item.label })).toHaveAttribute(
        "href",
        item.href
      )
    }
    expect(nav).toBeInTheDocument()
    expect(screen.getByRole("main")).toHaveTextContent("Placeholder content")
  })

  it("hides admin-only links like Settings unless the viewer is an admin", () => {
    render(<AdminShell>x</AdminShell>)

    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull()
    expect(screen.getByRole("link", { name: "Applications" })).toBeInTheDocument()
  })

  it("offers Create Event above the links", () => {
    render(<AdminShell>content</AdminShell>)
    expect(screen.getByRole("link", { name: "Create Event" })).toHaveAttribute("href", "/admin/events/new")
  })

  it("matches the Figma admin nav order", () => {
    expect(DEFAULT_ADMIN_NAV_ITEMS.map((item) => item.label)).toEqual([
      "Homepage",
      "Volunteers",
      "Applications",
      "Events",
      "Reporting & Analytics",
    ])
    expect(DEFAULT_ADMIN_UTILITY_NAV_ITEMS.map((item) => item.label)).toEqual(["Settings"])
  })

  it("marks the current route link and titles the header with it", () => {
    render(<AdminShell>x</AdminShell>)
    expect(screen.getByRole("banner")).toHaveTextContent("Homepage")
    expect(screen.getByRole("link", { name: "Homepage" })).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(screen.getByRole("link", { name: "Events" })).not.toHaveAttribute(
      "aria-current"
    )
  })

  it("titles the header for a manager on an admin-only page, without showing its link", () => {
    mockPathname.mockReturnValueOnce("/admin/settings/team")
    render(<AdminShell>x</AdminShell>)
    expect(screen.getByRole("banner")).toHaveTextContent("Settings")
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument()
  })

  it("accepts custom nav items", () => {
    render(
      <AdminShell navItems={[{ label: "Reports", href: "/admin/reports" }]}>
        x
      </AdminShell>
    )
    expect(screen.getByRole("link", { name: "Reports" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Homepage" })).toBeNull()
  })

  it("renders the account slot in the sidebar footer", () => {
    render(<AdminShell account={<p>Account probe</p>}>x</AdminShell>)
    expect(screen.getByText("Account probe")).toBeInTheDocument()
  })

  it("toggles the desktop sidebar by click and keyboard", async () => {
    const user = userEvent.setup()
    render(<AdminShell>x</AdminShell>)

    const toggle = screen.getByRole("button", { name: "Collapse sidebar" })
    expect(toggle).toHaveAttribute("aria-expanded", "true")

    await user.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(toggle).toHaveAccessibleName("Expand sidebar")

    toggle.focus()
    await user.keyboard("{Enter}")
    expect(toggle).toHaveAttribute("aria-expanded", "true")

    await user.keyboard(" ")
    expect(toggle).toHaveAttribute("aria-expanded", "false")
  })

  it("opens and closes the mobile drawer", async () => {
    const user = userEvent.setup()
    render(<AdminShell>x</AdminShell>)

    const open = screen.getByRole("button", { name: "Open navigation" })
    expect(open).toHaveAttribute("aria-expanded", "false")

    await user.click(open)
    expect(open).toHaveAttribute("aria-expanded", "true")

    await user.click(screen.getByRole("button", { name: "Close navigation" }))
    expect(open).toHaveAttribute("aria-expanded", "false")
  })

  it("keeps the closed mobile drawer out of the DOM (nothing to tab into)", () => {
    render(<AdminShell>x</AdminShell>)
    expect(screen.queryByRole("button", { name: "Close navigation" })).toBeNull()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("moves focus into the drawer, closes on Escape, and returns focus", async () => {
    const user = userEvent.setup()
    render(<AdminShell>x</AdminShell>)

    const open = screen.getByRole("button", { name: "Open navigation" })
    await user.click(open)
    const drawer = await screen.findByRole("dialog")
    await waitFor(() => expect(drawer).toContainElement(document.activeElement as HTMLElement))

    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(open).toHaveAttribute("aria-expanded", "false")
    expect(open).toHaveFocus()
  })

  it("keeps children mounted across toggles (no remount / layout reset)", async () => {
    const user = userEvent.setup()
    render(
      <AdminShell>
        <input aria-label="probe" defaultValue="" />
      </AdminShell>
    )
    const input = screen.getByLabelText("probe")
    await user.type(input, "kept")
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }))
    expect(screen.getByLabelText("probe")).toBe(input)
    expect(input).toHaveValue("kept")
  })
})
