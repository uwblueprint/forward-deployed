import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { Breadcrumbs } from "@/components/common/data-display/Breadcrumbs"
import { PageHeader } from "@/components/common/data-display/PageHeader"

import { AdminShell } from "./AdminShell"

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/applications/abc",
}))

// PageHeader draws its own <header>, so the shell's top bar is the first banner.
function topBar() {
  return screen.getAllByRole("banner")[0]
}

const TRAIL = [
  { label: "Volunteers", href: "/admin/volunteers" },
  { label: "Applications", href: "/admin/applications" },
  { label: "Zara Ali" },
]

describe("breadcrumbs in the top bar", () => {
  it("moves a top-bar trail out of the page and into the shell's top bar", () => {
    render(
      <AdminShell>
        <PageHeader title="Zara Ali" breadcrumbs={TRAIL} breadcrumbsPlacement="top-bar" />
      </AdminShell>
    )

    const banner = topBar()
    const trail = within(banner).getByRole("navigation", { name: "Breadcrumb" })
    expect(within(trail).getByRole("link", { name: "Back to Applications" })).toHaveAttribute("href", "/admin/applications")
    expect(within(trail).getByRole("link", { name: "Volunteers" })).toHaveAttribute("href", "/admin/volunteers")
    expect(within(trail).getByText("Zara Ali")).toHaveAttribute("aria-current", "page")
    expect(within(screen.getByRole("main")).queryByRole("navigation", { name: "Breadcrumb" })).toBeNull()
    expect(screen.getByRole("heading", { level: 1, name: "Zara Ali" })).toBeInTheDocument()
  })

  it("leaves page breadcrumbs where they are by default, with the nav title in the top bar", () => {
    render(
      <AdminShell>
        <PageHeader title="Zara Ali" breadcrumbs={TRAIL} />
      </AdminShell>
    )

    expect(within(screen.getByRole("main")).getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument()
    const banner = topBar()
    expect(within(banner).queryByRole("navigation", { name: "Breadcrumb" })).toBeNull()
    expect(banner).toHaveTextContent("Applications")
  })

  it("falls back to the nav title once the page with the trail is gone", async () => {
    const user = userEvent.setup()
    function Page() {
      const [show, setShow] = useState(true)
      return (
        <>
          {show && <Breadcrumbs items={TRAIL} placement="top-bar" />}
          <button type="button" onClick={() => setShow(false)}>
            Leave
          </button>
        </>
      )
    }
    render(
      <AdminShell>
        <Page />
      </AdminShell>
    )

    const banner = topBar()
    expect(within(banner).getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Leave" }))
    expect(within(banner).queryByRole("navigation", { name: "Breadcrumb" })).toBeNull()
    expect(banner).toHaveTextContent("Applications")
  })

  it("stays in place outside a shell", () => {
    render(<Breadcrumbs items={TRAIL} placement="top-bar" />)
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to Applications" })).toBeInTheDocument()
  })
})
