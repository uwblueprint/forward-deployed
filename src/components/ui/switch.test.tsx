import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Label } from "./label"
import { Switch } from "./switch"

describe("Switch", () => {
  it("is a switch named by its wrapping label", () => {
    render(
      <Label>
        <Switch /> Email me updates
      </Label>
    )

    const control = screen.getByRole("switch", { name: "Email me updates" })
    expect(control).toHaveAttribute("aria-checked", "false")
  })

  it("toggles with a click on the label or the space key", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(
      <Label>
        <Switch onCheckedChange={onCheckedChange} /> Email me updates
      </Label>
    )
    const control = screen.getByRole("switch", { name: "Email me updates" })

    await user.click(screen.getByText("Email me updates"))
    expect(control).toHaveAttribute("aria-checked", "true")
    expect(onCheckedChange.mock.lastCall?.[0]).toBe(true)

    control.focus()
    await user.keyboard(" ")
    expect(control).toHaveAttribute("aria-checked", "false")
  })

  it("ignores input when disabled", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(
      <Label>
        <Switch disabled onCheckedChange={onCheckedChange} /> Email me updates
      </Label>
    )
    const control = screen.getByRole("switch", { name: "Email me updates" })

    await user.click(control)
    expect(onCheckedChange).not.toHaveBeenCalled()
    expect(control).toHaveAttribute("aria-disabled", "true")
  })

  it("submits its value with a form", async () => {
    const user = userEvent.setup()
    render(
      <form aria-label="Preferences">
        <Label>
          <Switch name="updates" /> Email me updates
        </Label>
      </form>
    )

    await user.click(screen.getByRole("switch", { name: "Email me updates" }))
    const data = new FormData(screen.getByRole("form", { name: "Preferences" }) as HTMLFormElement)
    expect(data.get("updates")).toBe("on")
  })
})
