import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { Label } from "./label"
import { RadioGroup, RadioGroupItem } from "./radio-group"

function Sizes({ onValueChange, disabled }: { onValueChange?: (value: unknown) => void; disabled?: boolean }) {
  return (
    <>
      <p id="size-label">T-shirt size</p>
      <RadioGroup aria-labelledby="size-label" defaultValue="m" onValueChange={onValueChange} disabled={disabled}>
        <Label>
          <RadioGroupItem value="s" /> Small
        </Label>
        <Label>
          <RadioGroupItem value="m" /> Medium
        </Label>
        <Label>
          <RadioGroupItem value="l" /> Large
        </Label>
      </RadioGroup>
    </>
  )
}

describe("RadioGroup", () => {
  it("is a named group of named radios with one selected", () => {
    render(<Sizes />)

    expect(screen.getByRole("radiogroup", { name: "T-shirt size" })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Medium" })).toHaveAttribute("aria-checked", "true")
    expect(screen.getByRole("radio", { name: "Small" })).toHaveAttribute("aria-checked", "false")
  })

  it("selects with a click on the label and moves with the arrow keys", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<Sizes onValueChange={onValueChange} />)

    await user.click(screen.getByText("Large"))
    expect(screen.getByRole("radio", { name: "Large" })).toHaveAttribute("aria-checked", "true")
    expect(onValueChange.mock.lastCall?.[0]).toBe("l")

    await user.keyboard("{ArrowUp}")
    expect(screen.getByRole("radio", { name: "Medium" })).toHaveAttribute("aria-checked", "true")
    expect(screen.getByRole("radio", { name: "Medium" })).toHaveFocus()
  })

  it("ignores input when disabled", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<Sizes onValueChange={onValueChange} disabled />)

    await user.click(screen.getByRole("radio", { name: "Small" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByRole("radio", { name: "Medium" })).toHaveAttribute("aria-checked", "true")
  })
})
