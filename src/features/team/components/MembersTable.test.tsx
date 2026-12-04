import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { setUserRoleAction } = vi.hoisted(() => ({ setUserRoleAction: vi.fn() }))

vi.mock("../api/actions", () => ({ setUserRoleAction }))

import type { TeamMember } from "../types"
import { MembersTable } from "./MembersTable"

const members: TeamMember[] = [
  { id: "u1", firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", role: "admin", isCurrentUser: true },
  { id: "u2", firstName: "Grace", lastName: "Hopper", email: "grace@example.com", role: "manager", isCurrentUser: false },
  { id: "u3", firstName: "Alan", lastName: "Turing", email: "alan@example.com", role: "volunteer", isCurrentUser: false },
  { id: "u4", firstName: "Katherine", lastName: "Johnson", email: "katherine@example.com", role: "admin", isCurrentUser: false },
]

beforeEach(() => {
  vi.clearAllMocks()
})

describe("MembersTable", () => {
  it("lists each member's name, email, and role", () => {
    render(<MembersTable members={members} />)

    expect(screen.getByText("ada@example.com")).toBeInTheDocument()
    expect(screen.getByText("grace@example.com")).toBeInTheDocument()
    expect(screen.getByText("alan@example.com")).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Role for Ada Lovelace" })).toHaveTextContent("Admin")
    expect(screen.getByRole("combobox", { name: "Role for Grace Hopper" })).toHaveTextContent("Manager")
    expect(screen.getByRole("combobox", { name: "Role for Alan Turing" })).toHaveTextContent("Volunteer")
  })

  it("disables the role control for the current user without showing an error", () => {
    render(<MembersTable members={members} />)

    expect(screen.getByRole("combobox", { name: "Role for Ada Lovelace" })).toBeDisabled()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("applies a manager <-> volunteer change immediately, without a dialog", async () => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: true })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Grace Hopper" }))
    await user.click(await screen.findByRole("option", { name: "Volunteer" }))

    expect(setUserRoleAction).toHaveBeenCalledWith("u2", "volunteer")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(await screen.findByText("Role updated.")).toBeInTheDocument()
  })

  it("opens a confirm dialog for a change to admin and only calls the action on confirm", async () => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: true })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Alan Turing" }))
    await user.click(await screen.findByRole("option", { name: "Admin" }))

    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Make Alan Turing an admin?")
    expect(setUserRoleAction).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole("button", { name: "Confirm" }))

    expect(setUserRoleAction).toHaveBeenCalledWith("u3", "admin")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByRole("combobox", { name: "Role for Alan Turing" })).toHaveTextContent("Admin")
  })

  it("opens a confirm dialog for a change away from admin and only calls the action on confirm", async () => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: true })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Katherine Johnson" }))
    await user.click(await screen.findByRole("option", { name: "Manager" }))

    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("Remove Katherine Johnson as admin?")
    expect(setUserRoleAction).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole("button", { name: "Confirm" }))

    expect(setUserRoleAction).toHaveBeenCalledWith("u4", "manager")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByRole("combobox", { name: "Role for Katherine Johnson" })).toHaveTextContent("Manager")
  })

  it("reverts the select and makes no call when the confirm dialog is cancelled", async () => {
    const user = userEvent.setup()
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Alan Turing" }))
    await user.click(await screen.findByRole("option", { name: "Admin" }))

    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(setUserRoleAction).not.toHaveBeenCalled()
    expect(screen.getByRole("combobox", { name: "Role for Alan Turing" })).toHaveTextContent("Volunteer")
  })

  it("reverts the select and shows the error when a confirmed admin change fails", async () => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: false, reason: "forbidden" })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Alan Turing" }))
    await user.click(await screen.findByRole("option", { name: "Admin" }))

    const dialog = await screen.findByRole("dialog")
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }))

    expect(await within(dialog).findByText("Only admins can do this.")).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Role for Alan Turing", hidden: true })).toHaveTextContent("Volunteer")
  })

  it("reverts the select and shows the error when an immediate change fails", async () => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: false, reason: "backend" })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Grace Hopper" }))
    await user.click(await screen.findByRole("option", { name: "Volunteer" }))

    expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Role for Grace Hopper" })).toHaveTextContent("Manager")
  })

  it.each([
    ["self", "You can't change your own role."],
    ["not-found", "That member is no longer in your organization. Refresh the page."],
    ["unauthenticated", "Your session ended. Sign in again."],
  ])("shows the mapped message for reason %s", async (reason, message) => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: false, reason })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Grace Hopper" }))
    await user.click(await screen.findByRole("option", { name: "Volunteer" }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it("shows a field-level message for a validation failure", async () => {
    const user = userEvent.setup()
    setUserRoleAction.mockResolvedValue({ ok: false, reason: "validation", fieldErrors: {} })
    render(<MembersTable members={members} />)

    await user.click(screen.getByRole("combobox", { name: "Role for Grace Hopper" }))
    await user.click(await screen.findByRole("option", { name: "Volunteer" }))

    expect(await screen.findByText("Check the selected role.")).toBeInTheDocument()
  })
})
