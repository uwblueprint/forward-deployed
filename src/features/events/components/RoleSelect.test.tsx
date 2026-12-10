import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { RoleSelect } from "./RoleSelect"

const mockSetRole = vi.fn()
const mockRefresh = vi.fn()

vi.mock("../api/actions", () => ({ setRegistrationRoleAction: (...args: unknown[]) => mockSetRole(...args) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mockRefresh }) }))

const roles = [
  { id: "role-1", name: "Setup", spots: 1, filled: 1 },
  { id: "role-2", name: "Greeter", spots: 3, filled: 3 },
]

function renderSelect(roleId: string | null = "role-1") {
  const onError = vi.fn()
  render(<RoleSelect registrationId="r1" volunteerName="Morgan Chen" roleId={roleId} roles={roles} onError={onError} />)
  return { onError, select: screen.getByRole("combobox", { name: "Role for Morgan Chen" }) }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockSetRole.mockResolvedValue({ ok: true, data: null })
})

describe("RoleSelect", () => {
  it("keeps a full role open to whoever holds it, and clears the role", async () => {
    const user = userEvent.setup()
    const { select } = renderSelect()
    expect(select).toHaveTextContent("Setup")
    await user.click(select)
    expect(await screen.findByRole("option", { name: "Setup" })).not.toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("option", { name: "Greeter (full)" })).toHaveAttribute("aria-disabled", "true")
    await user.click(screen.getByRole("option", { name: "No role" }))
    expect(mockSetRole).toHaveBeenCalledWith("r1", null)
    expect(mockRefresh).toHaveBeenCalled()
  })

  it("goes back and explains when the role filled up meanwhile", async () => {
    mockSetRole.mockResolvedValue({ ok: false, error: { type: "role-full" } })
    const user = userEvent.setup()
    const onError = vi.fn()
    const open = [{ id: "role-3", name: "Runner", spots: 2, filled: 1 }]
    render(<RoleSelect registrationId="r1" volunteerName="Morgan Chen" roleId={null} roles={open} onError={onError} />)
    const select = screen.getByRole("combobox", { name: "Role for Morgan Chen" })
    await user.click(select)
    await user.click(await screen.findByRole("option", { name: "Runner" }))

    expect(mockSetRole).toHaveBeenCalledWith("r1", "role-3")
    expect(onError).toHaveBeenLastCalledWith(expect.stringMatching(/role is full/))
    expect(select).toHaveTextContent("No role")
  })

  it("is read-only when disabled", () => {
    render(<RoleSelect registrationId="r1" volunteerName="Morgan Chen" roleId={null} roles={roles} disabled onError={vi.fn()} />)
    expect(screen.getByRole("combobox", { name: "Role for Morgan Chen" })).toBeDisabled()
  })
})
