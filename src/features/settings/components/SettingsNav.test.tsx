import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/settings" }))

import { SettingsNav } from "./SettingsNav"

describe("SettingsNav", () => {
  it("links to Organization and Team", () => {
    render(<SettingsNav />)

    expect(screen.getByRole("link", { name: "Organization" })).toHaveAttribute("href", "/admin/settings")
    expect(screen.getByRole("link", { name: "Team" })).toHaveAttribute("href", "/admin/settings/team")
  })

  it("marks the current page as active", () => {
    render(<SettingsNav />)

    expect(screen.getByRole("link", { name: "Organization" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Team" })).not.toHaveAttribute("aria-current")
  })
})
