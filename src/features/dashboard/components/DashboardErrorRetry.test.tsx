import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

const { mockRefresh } = vi.hoisted(() => ({ mockRefresh: vi.fn() }))

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

import { DashboardErrorRetry } from "./DashboardErrorRetry"

describe("DashboardErrorRetry", () => {
  it("renders the given copy and calls router.refresh() from Try again", async () => {
    const user = userEvent.setup()
    render(<DashboardErrorRetry title="Couldn't load the dashboard" description="Try again." />)

    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the dashboard")
    await user.click(screen.getByRole("button", { name: "Try again" }))
    expect(mockRefresh).toHaveBeenCalledOnce()
  })
})
