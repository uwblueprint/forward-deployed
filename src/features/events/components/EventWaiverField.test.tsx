import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockUpload, mockDiscard } = vi.hoisted(() => ({ mockUpload: vi.fn(), mockDiscard: vi.fn() }))
vi.mock("./eventFileUpload", () => ({ uploadEventFile: mockUpload, discardUpload: mockDiscard }))

import { EventWaiverField } from "./EventWaiverField"

const pdf = () => new File(["%PDF"], "waiver.pdf", { type: "application/pdf" })

beforeEach(() => vi.clearAllMocks())

describe("EventWaiverField", () => {
  it("uploads an optional waiver", async () => {
    mockUpload.mockResolvedValue({ ok: true, path: "org-1/w.pdf" })
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventWaiverField value={null} savedValue={null} onChange={onChange} />)

    expect(screen.getByText("Event Waiver")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Upload waiver" })).toHaveAccessibleDescription(
      "Optional. Volunteers download it, sign it and upload a copy when they register."
    )
    await user.upload(screen.getByLabelText("Waiver file"), pdf())
    expect(mockUpload).toHaveBeenCalledWith("waiver", expect.any(File))
    expect(onChange).toHaveBeenCalledWith("org-1/w.pdf")
  })

  it("links to the saved waiver and removes it", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventWaiverField eventId="e1" value="org-1/w.pdf" savedValue="org-1/w.pdf" onChange={onChange} />)

    expect(screen.getByRole("link", { name: "Open the waiver (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/events/e1/waiver"
    )
    expect(screen.queryByRole("button", { name: "Upload waiver" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Remove the waiver" }))
    expect(onChange).toHaveBeenCalledWith(null)
    expect(mockDiscard).not.toHaveBeenCalled()
  })

  it("marks a new waiver as added on save, with no link yet, and discards it when removed", async () => {
    const user = userEvent.setup()
    render(<EventWaiverField eventId="e1" value="org-1/new.pdf" savedValue="org-1/old.pdf" onChange={vi.fn()} />)

    expect(screen.getByText("PDF · added when you save")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Remove the waiver" }))
    expect(mockDiscard).toHaveBeenCalledWith("waiver", "org-1/new.pdf")
  })

  it("shows why an upload failed", async () => {
    mockUpload.mockResolvedValue({ ok: false, message: "Choose a PDF of 5 MB or less." })
    const user = userEvent.setup()
    render(<EventWaiverField value={null} savedValue={null} onChange={vi.fn()} />)
    await user.upload(screen.getByLabelText("Waiver file"), pdf())
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a PDF of 5 MB or less.")
  })
})
