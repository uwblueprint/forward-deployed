import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { DashboardSkeleton } from "./DashboardSkeleton"

describe("DashboardSkeleton", () => {
  it("announces that the dashboard is loading and hides the placeholder shapes", () => {
    const { container } = render(<DashboardSkeleton />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading dashboard")
    // Figma "Admin Dashboard / Loading": greeting, two KPI tiles, heading, three rows, profile card.
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(8)
    expect(container.querySelector('[aria-hidden="true"]')).toContainElement(
      container.querySelector('[data-slot="skeleton"]') as HTMLElement
    )
  })
})
