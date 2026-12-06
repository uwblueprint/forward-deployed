import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CopyableLink } from "./CopyableLink"

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ shouldAdvanceTime: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("CopyableLink", () => {
  it("copies the link and shows Copied, then reverts", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined)
    render(<CopyableLink link="https://example.com/auth/invite?token=abc" label="Invite link" />)

    await user.click(screen.getByRole("button", { name: "Copy" }))

    expect(writeText).toHaveBeenCalledWith("https://example.com/auth/invite?token=abc")
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument()

    vi.advanceTimersByTime(2000)
    await waitFor(() => expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument())
  })

  it("leaves the text selectable when the clipboard call fails", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"))
    render(<CopyableLink link="https://example.com/auth/invite?token=abc" label="Invite link" />)

    const select = vi.spyOn(HTMLInputElement.prototype, "select")
    await user.click(screen.getByRole("button", { name: "Copy" }))

    await waitFor(() => expect(select).toHaveBeenCalled())
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument()
  })

  it("shows the won't-be-shown-again note", () => {
    render(<CopyableLink link="https://example.com/auth/invite?token=abc" label="Invite link" />)

    expect(screen.getByText("This link won't be shown again. Copy it now.")).toBeInTheDocument()
  })
})
