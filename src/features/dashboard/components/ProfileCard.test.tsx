import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { ProfileCard } from "./ProfileCard"

describe("ProfileCard", () => {
  it("shows the role, name and email, with initials in the avatar", () => {
    render(<ProfileCard name="Famay Wuong" email="famay.wuong@uwblueprint.org" role="admin" />)
    const card = screen.getByRole("region", { name: "Your profile" })
    expect(card).toHaveTextContent("Administrator")
    expect(card).toHaveTextContent("Famay Wuong")
    expect(card).toHaveTextContent("famay.wuong@uwblueprint.org")
    expect(within(card).getByText("FW")).toBeInTheDocument()
  })

  it("links the gear to Settings for admins only", () => {
    const { rerender } = render(<ProfileCard name="Famay Wuong" email="f@example.org" role="admin" />)
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/admin/settings")

    rerender(<ProfileCard name="Famay Wuong" email="f@example.org" role="manager" />)
    expect(screen.getByRole("region", { name: "Your profile" })).toHaveTextContent("Manager")
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull()
  })
})
