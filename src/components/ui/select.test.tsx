import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Label } from "./label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "./select"

const ROLES = { admin: "Admin", staff: "Staff", viewer: "Viewer" }

function RoleSelect({
  size,
  disabled,
  invalid,
  onValueChange,
}: {
  size?: "lg" | "default" | "sm"
  disabled?: boolean
  invalid?: boolean
  onValueChange?: (value: unknown) => void
}) {
  return (
    <>
      <Label htmlFor="role">Role</Label>
      <Select items={ROLES} defaultValue="staff" onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id="role" size={size} aria-invalid={invalid || undefined}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Roles</SelectLabel>
            {Object.entries(ROLES).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </>
  )
}

describe("Select", () => {
  it.each(["lg", "default", "sm"] as const)("is a combobox named by its label at size %s", (size) => {
    render(<RoleSelect size={size} />)

    expect(screen.getByRole("combobox", { name: "Role" })).toHaveTextContent("Staff")
  })

  it("lists the options, marks the chosen one and picks a new one", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<RoleSelect onValueChange={onValueChange} />)

    await user.click(screen.getByRole("combobox", { name: "Role" }))
    expect(await screen.findByRole("option", { name: "Staff" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("option", { name: "Admin" })).toHaveAttribute("aria-selected", "false")

    await user.click(screen.getByRole("option", { name: "Admin" }))
    expect(onValueChange.mock.lastCall?.[0]).toBe("admin")
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Role" })).toHaveTextContent("Admin"))
  })

  it("passes invalid and disabled through to the trigger", () => {
    const { rerender } = render(<RoleSelect invalid />)
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveAttribute("aria-invalid", "true")

    rerender(<RoleSelect disabled />)
    expect(screen.getByRole("combobox", { name: "Role" })).toBeDisabled()
  })
})
