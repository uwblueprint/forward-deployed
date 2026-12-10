import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { RosterFilters } from "./RosterFilters"

const options = [
  { value: "registered", label: "Registered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "rejected", label: "Rejected" },
] as const

function renderFilters(selected: ("registered" | "cancelled" | "rejected")[]) {
  const onChange = vi.fn()
  render(<RosterFilters label="Sign-ups" options={[...options]} selected={selected} onChange={onChange} />)
  return onChange
}

describe("RosterFilters", () => {
  it("is plain Filters while every option is on", () => {
    renderFilters(["registered", "cancelled", "rejected"])
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument()
  })

  it("names the kinds shown, not a count that reads like rows", () => {
    renderFilters(["registered"])
    expect(screen.getByRole("button", { name: "Filters, showing Registered" })).toBeInTheDocument()
  })

  it("lists several kinds in the options' order", () => {
    renderFilters(["rejected", "registered"])
    expect(screen.getByRole("button", { name: "Filters, showing Registered and Rejected" })).toBeInTheDocument()
  })

  it("says when nothing is shown", () => {
    renderFilters([])
    expect(screen.getByRole("button", { name: "Filters, showing nothing" })).toBeInTheDocument()
  })

  it("turns an option back on in the options' order", async () => {
    const user = userEvent.setup()
    const onChange = renderFilters(["rejected"])
    await user.click(screen.getByRole("button", { name: "Filters, showing Rejected" }))
    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Registered" }))
    expect(onChange).toHaveBeenCalledWith(["registered", "rejected"])
  })
})
