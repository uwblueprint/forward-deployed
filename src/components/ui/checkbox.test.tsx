import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Checkbox } from "./checkbox"
import { Label } from "./label"

describe("Checkbox", () => {
  it("is a checkbox named by its wrapping label that toggles on click", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(
      <Label>
        <Checkbox onCheckedChange={onCheckedChange} /> Required
      </Label>
    )
    const box = screen.getByRole("checkbox", { name: "Required" })

    expect(box).not.toBeChecked()
    await user.click(screen.getByText("Required"))
    expect(box).toBeChecked()
    expect(onCheckedChange.mock.lastCall?.[0]).toBe(true)
  })

  it("reports the mixed state", () => {
    render(
      <Label>
        <Checkbox indeterminate /> Select all
      </Label>
    )

    expect(screen.getByRole("checkbox", { name: "Select all" })).toHaveAttribute("aria-checked", "mixed")
  })

  it("ignores input when disabled", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(
      <Label>
        <Checkbox disabled onCheckedChange={onCheckedChange} /> Required
      </Label>
    )
    const box = screen.getByRole("checkbox", { name: "Required" })

    await user.click(box)
    expect(onCheckedChange).not.toHaveBeenCalled()
    expect(box).toHaveAttribute("aria-disabled", "true")
  })
})
