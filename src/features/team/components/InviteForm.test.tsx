import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { createInvitationAction } = vi.hoisted(() => ({ createInvitationAction: vi.fn() }))

vi.mock("../api/actions", () => ({ createInvitationAction }))

import { InviteForm } from "./InviteForm"

beforeEach(() => {
  vi.clearAllMocks()
})

describe("InviteForm", () => {
  it("creates an invite and shows the full link", async () => {
    const user = userEvent.setup()
    createInvitationAction.mockResolvedValue({ ok: true, invitationId: "inv-1", invitePath: "/auth/invite?token=abc" })
    render(<InviteForm />)

    await user.type(screen.getByLabelText("Email"), "person@example.com")
    await user.click(screen.getByRole("combobox", { name: "Role" }))
    await user.click(await screen.findByRole("option", { name: "Manager" }))
    await user.click(screen.getByRole("button", { name: "Create invite link" }))

    expect(createInvitationAction).toHaveBeenCalledWith("person@example.com", "manager")
    expect(await screen.findByLabelText("Invite link")).toHaveValue(`${window.location.origin}/auth/invite?token=abc`)
  })

  it("shows a field error under the email input for an invalid address", async () => {
    const user = userEvent.setup()
    createInvitationAction.mockResolvedValue({
      ok: false,
      reason: "validation",
      fieldErrors: { email: ["Enter a valid email address."] },
    })
    render(<InviteForm />)

    await user.click(screen.getByRole("button", { name: "Create invite link" }))

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument()
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true")
  })

  it.each([
    ["already-member", "That person is already a member."],
    ["forbidden", "Only admins can do this."],
    ["unauthenticated", "Your session ended. Sign in again."],
    ["backend", "Something went wrong. Try again."],
  ])("shows the mapped message for reason %s", async (reason, message) => {
    const user = userEvent.setup()
    createInvitationAction.mockResolvedValue({ ok: false, reason })
    render(<InviteForm />)

    await user.click(screen.getByRole("button", { name: "Create invite link" }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})
