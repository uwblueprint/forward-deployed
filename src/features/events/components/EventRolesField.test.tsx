import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EventRolesField, roleErrors, rolesInput, type RoleDraft } from "./EventRolesField"

const driver: RoleDraft = { key: "r1", id: "r1", name: "Driver", spots: "2", filled: 3 }
const greeter: RoleDraft = { key: "r2", name: "Greeter", spots: "" }

describe("roleErrors and rolesInput", () => {
  it("needs a unique name and whole-number spots", () => {
    expect(roleErrors([driver, greeter])).toEqual({})
    expect(roleErrors([{ ...greeter, name: " " }])).toEqual({ r2: "Enter the role's name" })
    expect(roleErrors([driver, { ...greeter, name: "DRIVER" }])).toEqual({ r2: "Each role can only appear once" })
    expect(roleErrors([{ ...greeter, spots: "1.5" }])).toEqual({
      r2: "Enter a whole number of spots of at least 1, or leave it blank",
    })
    expect(roleErrors([{ ...greeter, spots: "0" }])).toHaveProperty("r2")
  })

  it("sends trimmed names, spots as numbers and saved ids", () => {
    expect(rolesInput([driver, { ...greeter, name: " Greeter " }])).toEqual([
      { id: "r1", name: "Driver", spots: 2 },
      { name: "Greeter", spots: null },
    ])
  })
})

describe("EventRolesField", () => {
  it("shows the Figma prompt when there are no roles and adds one", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventRolesField roles={[]} onChange={onChange} />)

    expect(screen.getByRole("group", { name: "Roles" })).toBeInTheDocument()
    expect(screen.getByText("Have roles to attend this event?")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Add role" }))
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ name: "", spots: "" })])
  })

  it("edits, reorders and removes roles", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<EventRolesField roles={[driver, greeter]} onChange={onChange} />)

    expect(screen.getByRole("textbox", { name: "Role 1 spots" })).toHaveValue("2")
    expect(screen.getByText(/3 volunteers have this role/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Move role 1 up" })).toBeDisabled()

    await user.click(screen.getByRole("button", { name: "Move role 1 down" }))
    expect(onChange).toHaveBeenLastCalledWith([greeter, driver])
    await user.click(screen.getByRole("button", { name: "Remove Greeter" }))
    expect(onChange).toHaveBeenLastCalledWith([driver])
    await user.type(screen.getByRole("textbox", { name: "Role 2 spots" }), "5")
    expect(onChange).toHaveBeenLastCalledWith([driver, { ...greeter, spots: "5" }])
  })

  it("ties a row's error to its fields", () => {
    render(<EventRolesField roles={[greeter]} errors={{ r2: "Each role can only appear once" }} onChange={vi.fn()} />)
    expect(screen.getByRole("textbox", { name: "Role 1 name" })).toHaveAccessibleDescription(
      "Each role can only appear once"
    )
    expect(screen.getByRole("textbox", { name: "Role 1 name" })).toHaveAttribute("aria-invalid", "true")
  })
})
