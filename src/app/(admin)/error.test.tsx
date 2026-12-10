import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import AdminError from "./error"

describe("staff error boundary", () => {
  it("shows the state card, never the raw error message, and retries", async () => {
    const user = userEvent.setup()
    const retry = vi.fn()
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})

    render(<AdminError error={new Error("relation events does not exist")} retry={retry} />)

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong")
    expect(screen.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeInTheDocument()
    expect(screen.queryByText(/relation events/)).toBeNull()
    expect(consoleError).toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Try again" }))
    expect(retry).toHaveBeenCalledOnce()
    consoleError.mockRestore()
  })
})
