import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { revokeInvitationAction } = vi.hoisted(() => ({ revokeInvitationAction: vi.fn() }))

vi.mock("../api/actions", () => ({ revokeInvitationAction }))

import type { UnusedInvite } from "../types"
import { InviteList } from "./InviteList"

const invites: UnusedInvite[] = [
  { id: "inv-1", email: "person@example.com", role: "manager", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-08T00:00:00.000Z" },
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe("InviteList", () => {
  it("shows an empty state when there are no pending invites", () => {
    render(<InviteList invites={[]} />)

    expect(screen.getByText("No pending invites.")).toBeInTheDocument()
    expect(screen.queryByRole("table")).toBeNull()
  })

  it("lists each invite's email and role", () => {
    render(<InviteList invites={invites} />)

    expect(screen.getByText("person@example.com")).toBeInTheDocument()
    expect(screen.getByText("Manager")).toBeInTheDocument()
  })

  it("dates each invite on Toronto's calendar", () => {
    render(<InviteList invites={invites} />)

    // Midnight UTC on Jan 1 is still Dec 31 in Toronto.
    expect(screen.getByText("Dec 31, 2025")).toBeInTheDocument()
  })

  it("requires confirmation before revoking, and only calls the action on confirm", async () => {
    const user = userEvent.setup()
    revokeInvitationAction.mockResolvedValue({ ok: true })
    render(<InviteList invites={invites} />)

    await user.click(screen.getByRole("button", { name: "Revoke" }))
    const dialog = await screen.findByRole("dialog")
    expect(revokeInvitationAction).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole("button", { name: "Revoke invite" }))

    expect(revokeInvitationAction).toHaveBeenCalledWith("inv-1")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("makes no call when revoke is cancelled", async () => {
    const user = userEvent.setup()
    render(<InviteList invites={invites} />)

    await user.click(screen.getByRole("button", { name: "Revoke" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(revokeInvitationAction).not.toHaveBeenCalled()
  })

  it.each([
    ["not-found", "That invite is no longer active. Refresh the page."],
    ["forbidden", "Only admins can do this."],
    ["unauthenticated", "Your session ended. Sign in again."],
    ["backend", "Something went wrong. Try again."],
  ])("shows the mapped message for reason %s", async (reason, message) => {
    const user = userEvent.setup()
    revokeInvitationAction.mockResolvedValue({ ok: false, reason })
    render(<InviteList invites={invites} />)

    await user.click(screen.getByRole("button", { name: "Revoke" }))
    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Revoke invite" }))

    expect(await within(dialog).findByText(message)).toBeInTheDocument()
  })
})
