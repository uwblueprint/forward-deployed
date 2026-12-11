import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AvailabilityGrid } from "./AvailabilityGrid"

describe("AvailabilityGrid", () => {
  it("renders a checked cell for each selected slot and nothing else", () => {
    render(<AvailabilityGrid value={[{ weekday: "monday", shift: "morning" }]} onChange={() => {}} />)

    expect(screen.getByRole("checkbox", { name: "Monday morning" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Tuesday morning" })).not.toBeChecked()
  })

  it("adds a slot when an unselected cell is clicked", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<AvailabilityGrid value={[]} onChange={onChange} />)

    await user.click(screen.getByRole("checkbox", { name: "Friday evening" }))

    expect(onChange).toHaveBeenCalledWith([{ weekday: "friday", shift: "evening" }])
  })

  it("removes a slot when a selected cell is clicked", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <AvailabilityGrid
        value={[
          { weekday: "friday", shift: "evening" },
          { weekday: "saturday", shift: "morning" },
        ]}
        onChange={onChange}
      />
    )

    await user.click(screen.getByRole("checkbox", { name: "Friday evening" }))

    expect(onChange).toHaveBeenCalledWith([{ weekday: "saturday", shift: "morning" }])
  })

  it("toggling one cell leaves every other selected cell untouched", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <AvailabilityGrid value={[{ weekday: "saturday", shift: "morning" }]} onChange={onChange} />
    )

    await user.click(screen.getByRole("checkbox", { name: "Tuesday evening" }))

    expect(onChange).toHaveBeenCalledWith([
      { weekday: "saturday", shift: "morning" },
      { weekday: "tuesday", shift: "evening" },
    ])
  })

  it("renders disabled, non-interactive cells with no onChange (read-only)", () => {
    render(<AvailabilityGrid value={[{ weekday: "monday", shift: "morning" }]} />)

    // Read-only cells are plain buttons, not checkboxes.
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    const cells = screen.getAllByRole("button")
    expect(cells.every((cell) => (cell as HTMLButtonElement).disabled)).toBe(true)
  })

  it("says whether each read-only cell is available, not only by colour", () => {
    render(<AvailabilityGrid value={[{ weekday: "monday", shift: "morning" }]} />)

    expect(screen.getByRole("button", { name: "Monday morning" })).toHaveAccessibleDescription("Available")
    expect(screen.getByRole("button", { name: "Tuesday morning" })).toHaveAccessibleDescription("Not available")
  })

  it("draws the legend's Not available swatch in an empty cell's colour", () => {
    render(<AvailabilityGrid value={[]} legend />)

    const swatch = screen.getByText("Not available").previousElementSibling
    expect(swatch).toHaveClass("bg-muted")
    expect(screen.getByRole("button", { name: "Monday morning" })).toHaveClass("bg-muted")
  })
})
