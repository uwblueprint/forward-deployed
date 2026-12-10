import { render, screen, waitFor, within } from "@testing-library/react"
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

// The desktop sidebar; the closed mobile drawer is not in the DOM.
function sidebarNav() {
  return screen.getByRole("navigation", { name: "Admin" })
}

describe("AdminShell", () => {
  it("renders nav links and children in the main area", () => {
    render(
      <AdminShell isAdmin>
        <p>Placeholder content</p>
      </AdminShell>
    )

    const items = [...DEFAULT_ADMIN_NAV_ITEMS, ...DEFAULT_ADMIN_UTILITY_NAV_ITEMS].flatMap((item) => [
      item,
      ...(item.children ?? []),
    ])
    for (const item of items) {
      expect(within(sidebarNav()).getByRole("link", { name: item.label })).toHaveAttribute("href", item.href)
    }
    expect(screen.getByRole("main")).toHaveTextContent("Placeholder content")
  })

  it("lists the links under a Pages label, in the newest Figma order", () => {
    render(<AdminShell isAdmin>x</AdminShell>)
    const pages = within(sidebarNav()).getByRole("list", { name: "Pages" })
    expect(within(pages).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Homepage",
      "Volunteers",
      "All Volunteers",
      "Applications",
      "Events",
      "Reporting & Analytics",
    ])
    expect(within(pages).queryByRole("link", { name: "Settings" })).toBeNull()
    expect(within(sidebarNav()).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/admin/settings")
  })

  it("nests All Volunteers and Applications under Volunteers", () => {
    render(<AdminShell>x</AdminShell>)
    const volunteers = within(sidebarNav()).getByRole("link", { name: "Volunteers" }).closest("li")!
    const nested = within(volunteers).getByRole("list")
    expect(within(nested).getByRole("link", { name: "All Volunteers" })).toHaveAttribute("href", "/admin/volunteers/directory")
    expect(within(nested).getByRole("link", { name: "Applications" })).toHaveAttribute("href", "/admin/applications")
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

  it("marks the current route link and names the top bar 'Home' on the dashboard", () => {
    render(<AdminShell>x</AdminShell>)
    expect(screen.getByRole("banner")).toHaveTextContent("Home")
    expect(screen.getByRole("banner")).not.toHaveTextContent("Homepage")
    expect(screen.getByRole("link", { name: "Homepage" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Events" })).not.toHaveAttribute("aria-current")
  })

  it("marks the directory as current on its own page and the section on the CRM home", () => {
    mockPathname.mockReturnValue("/admin/volunteers/directory")
    const { unmount } = render(<AdminShell>x</AdminShell>)
    expect(screen.getByRole("link", { name: "All Volunteers" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Volunteers" })).not.toHaveAttribute("aria-current")
    expect(screen.getByRole("banner")).toHaveTextContent("All Volunteers")
    unmount()

    mockPathname.mockReturnValue("/admin/volunteers")
    render(<AdminShell>x</AdminShell>)
    expect(screen.getByRole("link", { name: "Volunteers" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "All Volunteers" })).not.toHaveAttribute("aria-current")
    mockPathname.mockReturnValue("/admin/dashboard")
  })

  it("keeps Applications current on an application's own page", () => {
    mockPathname.mockReturnValue("/admin/applications/abc")
    render(<AdminShell>x</AdminShell>)
    expect(screen.getByRole("link", { name: "Applications" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "All Volunteers" })).not.toHaveAttribute("aria-current")
    expect(screen.getByRole("banner")).toHaveTextContent("Applications")
    mockPathname.mockReturnValue("/admin/dashboard")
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

  it("hides admin-only sub-items from managers", () => {
    render(
      <AdminShell
        navItems={[
          {
            label: "People",
            href: "/admin/people",
            children: [
              { label: "Everyone", href: "/admin/people" },
              { label: "Audit", href: "/admin/audit", adminOnly: true },
            ],
          },
        ]}
      >
        x
      </AdminShell>
    )
    expect(screen.getByRole("link", { name: "Everyone" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Audit" })).toBeNull()
  })

  it("renders the account slot in the sidebar footer", () => {
    render(<AdminShell account={<p>Account probe</p>}>x</AdminShell>)
    expect(screen.getByText("Account probe")).toBeInTheDocument()
  })

  it("hides the sidebar from its own button and brings it back from the top bar, moving focus along", async () => {
    const user = userEvent.setup()
    render(<AdminShell>x</AdminShell>)

    const collapse = screen.getByRole("button", { name: "Collapse sidebar" })
    const sidebar = document.getElementById(collapse.getAttribute("aria-controls")!)!
    expect(collapse).toHaveAttribute("aria-expanded", "true")
    expect(screen.queryByRole("button", { name: "Expand sidebar" })).toBeNull()

    await user.click(collapse)
    expect(sidebar).toHaveClass("invisible", "w-0")
    const expand = screen.getByRole("button", { name: "Expand sidebar" })
    expect(expand).toHaveAttribute("aria-expanded", "false")
    expect(expand).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(sidebar).not.toHaveClass("invisible")
    expect(screen.queryByRole("button", { name: "Expand sidebar" })).toBeNull()
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveFocus()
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
    expect(within(drawer).getByRole("link", { name: "Applications" })).toBeInTheDocument()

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
