import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SendBlastButton } from "./SendBlastDialog"
import { testEvent } from "./testEvent"
import { testRegistration } from "./testRegistration"

const mockSend = vi.fn()
const mockRefresh = vi.fn()
const mockToast = { success: vi.fn(), info: vi.fn(), error: vi.fn() }

vi.mock("../api/actions", () => ({ sendEventBlastAction: (...args: unknown[]) => mockSend(...args) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))
vi.mock("@/components/ui/toast", () => ({
  toast: {
    success: (...args: unknown[]) => mockToast.success(...args),
    info: (...args: unknown[]) => mockToast.info(...args),
    error: (...args: unknown[]) => mockToast.error(...args),
  },
}))

const event = testEvent({ id: "e1", waitlist_enabled: true })
const roster = [
  testRegistration("r1", "Morgan"),
  testRegistration("r2", "Diana", { attendance_status: "attended" }),
  testRegistration("r3", "Priya", { status: "pending" }),
  testRegistration("r4", "Casey", { status: "cancelled" }),
]

async function openDialog(emailConfigured = false, registrations = roster) {
  const user = userEvent.setup()
  render(<SendBlastButton event={event} registrations={registrations} emailConfigured={emailConfigured} />)
  await user.click(screen.getByRole("button", { name: "Send Blast" }))
  return { user, dialog: await screen.findByRole("dialog", { name: "Send Blast" }) }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSend.mockResolvedValue({ ok: true, data: { id: "b1", deliveryStatus: "not_configured", recipients: 2 } })
})

describe("SendBlastButton", () => {
  it("shows who the blast goes to before it's sent, as the audience changes", async () => {
    const { user, dialog } = await openDialog()
    expect(within(dialog).getByText("2 registered volunteers")).toBeInTheDocument()

    await user.click(within(dialog).getByRole("combobox", { name: "Audience" }))
    await user.click(await screen.findByRole("option", { name: "Waitlisted volunteers" }))
    expect(within(dialog).getByText("1 waitlisted volunteer")).toBeInTheDocument()

    await user.click(within(dialog).getByRole("combobox", { name: "Audience" }))
    await user.click(await screen.findByRole("option", { name: "Registered and waitlisted" }))
    expect(within(dialog).getByText("3 volunteers, registered or waitlisted")).toBeInTheDocument()
  })

  it("says honestly that it's only saved while email isn't set up", async () => {
    const { user, dialog } = await openDialog()
    expect(within(dialog).getByText(/not emailed to anyone/)).toBeInTheDocument()

    await user.type(within(dialog).getByRole("textbox", { name: /Subject/ }), "Parking")
    await user.type(within(dialog).getByRole("textbox", { name: /Message/ }), "Use the north lot.")
    await user.click(within(dialog).getByRole("button", { name: "Send Blast" }))

    expect(mockSend).toHaveBeenCalledWith("e1", { subject: "Parking", body: "Use the north lot.", audience: "registered" })
    expect(mockToast.info).toHaveBeenCalledWith("Saved, not emailed: email isn't set up", {
      description: "It's in the blast history. None of the 2 volunteers received it.",
    })
    expect(mockToast.success).not.toHaveBeenCalled()
    expect(mockRefresh).toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("confirms a blast that was emailed", async () => {
    mockSend.mockResolvedValue({ ok: true, data: { id: "b1", deliveryStatus: "sent", recipients: 1 } })
    const { user, dialog } = await openDialog(true)
    expect(within(dialog).getByText(/Each volunteer gets their own copy/)).toBeInTheDocument()
    await user.type(within(dialog).getByRole("textbox", { name: /Subject/ }), "Hi")
    await user.type(within(dialog).getByRole("textbox", { name: /Message/ }), "Thanks")
    await user.click(within(dialog).getByRole("button", { name: "Send Blast" }))
    expect(mockToast.success).toHaveBeenCalledWith("Blast sent to 1 volunteer.")
  })

  it("asks for a subject and a message before sending", async () => {
    const { user, dialog } = await openDialog()
    await user.click(within(dialog).getByRole("button", { name: "Send Blast" }))
    expect(within(dialog).getByText("Enter a subject.")).toBeInTheDocument()
    expect(within(dialog).getByText("Write a message.")).toBeInTheDocument()
    expect(within(dialog).getByRole("textbox", { name: /Subject/ })).toHaveAttribute("aria-invalid", "true")
    expect(mockSend).not.toHaveBeenCalled()
  })

  it("can't send to an audience with nobody in it", async () => {
    const { dialog } = await openDialog(false, [testRegistration("r4", "Casey", { status: "cancelled" })])
    expect(within(dialog).getByText("0 registered volunteers")).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Send Blast" })).toBeDisabled()
  })

  it("keeps the dialog open with the reason when sending is refused", async () => {
    mockSend.mockResolvedValue({ ok: false, error: { type: "no-recipients" } })
    const { user, dialog } = await openDialog()
    await user.type(within(dialog).getByRole("textbox", { name: /Subject/ }), "Hi")
    await user.type(within(dialog).getByRole("textbox", { name: /Message/ }), "Thanks")
    await user.click(within(dialog).getByRole("button", { name: "Send Blast" }))
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument()
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
