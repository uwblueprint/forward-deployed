import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Banner } from "./banner"
import { Button } from "./button"

describe("Banner", () => {
  it("shows its message with a decorative icon and no buttons by default", () => {
    const { container } = render(<Banner>3 applications have waited more than 7 days.</Banner>)
    expect(screen.getByText("3 applications have waited more than 7 days.")).toBeInTheDocument()
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })

  it("can drop the icon", () => {
    const { container } = render(<Banner icon={null}>Message</Banner>)
    expect(container.querySelector("svg")).not.toBeInTheDocument()
  })

  it("passes a role through, so it can be a live status", () => {
    render(<Banner role="status">Message</Banner>)
    expect(screen.getByRole("status")).toHaveTextContent("Message")
  })

  it("renders an action and a named close button", async () => {
    const user = userEvent.setup()
    const onView = vi.fn()
    const onDismiss = vi.fn()
    render(
      <Banner action={<Button onClick={onView}>View</Button>} onDismiss={onDismiss} dismissLabel="Dismiss reminder">
        Message
      </Banner>
    )

    await user.click(screen.getByRole("button", { name: "View" }))
    expect(onView).toHaveBeenCalledOnce()

    await user.click(screen.getByRole("button", { name: "Dismiss reminder" }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })
})
