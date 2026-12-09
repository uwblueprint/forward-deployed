import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { MetricCard } from "./MetricCard"

describe("MetricCard", () => {
  it("renders the label and value, linking to href", () => {
    render(<MetricCard label="Upcoming Events" value={3} href="/admin/events" />)
    expect(screen.getByText("Upcoming Events")).toBeInTheDocument()
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Upcoming Events/ })).toHaveAttribute("href", "/admin/events")
  })

  it("renders no badge when none is given", () => {
    render(<MetricCard label="Upcoming Events" value={3} href="/admin/events" />)
    expect(screen.queryAllByRole("link")).toHaveLength(1)
  })

  it("renders the badge as its own link, separate from the card link", () => {
    render(
      <MetricCard
        label="Volunteers"
        value={12}
        href="/admin/volunteers"
        badge={{ label: "2 Awaiting Review", href: "/admin/applications" }}
      />
    )
    const links = screen.getAllByRole("link")
    expect(links).toHaveLength(2)
    const cardLink = screen.getByRole("link", { name: /Volunteers/ })
    const badgeLink = screen.getByRole("link", { name: "2 Awaiting Review" })
    expect(cardLink).toHaveAttribute("href", "/admin/volunteers")
    expect(badgeLink).toHaveAttribute("href", "/admin/applications")
    expect(cardLink).not.toContainElement(badgeLink)
  })

  it("is a plain tile without href", () => {
    render(<MetricCard label="Volunteers registered" value="3/6" />)
    expect(screen.getByText("3/6")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})
