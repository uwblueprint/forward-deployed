import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { RangeCalendar } from "./RangeCalendar"

const today = "2026-11-19"

describe("RangeCalendar", () => {
  it("opens on today's month with today as the one tab stop", () => {
    render(<RangeCalendar from="" to="" today={today} onSelect={vi.fn()} />)

    expect(screen.getByRole("grid", { name: "November 2026" })).toBeInTheDocument()
    const day = screen.getByRole("button", { name: "Thursday, November 19, 2026" })
    expect(day).toHaveAttribute("aria-current", "date")
    expect(day).toHaveAttribute("tabindex", "0")
    expect(screen.getByRole("button", { name: "Friday, November 20, 2026" })).toHaveAttribute("tabindex", "-1")
  })

  it("marks a chosen range as selected", () => {
    render(<RangeCalendar from="2026-11-17" to="2026-11-20" today={today} onSelect={vi.fn()} />)

    const selected = (name: string) => screen.getByRole("button", { name }).closest("td")
    expect(selected("Tuesday, November 17, 2026")).toHaveAttribute("aria-selected", "true")
    expect(selected("Wednesday, November 18, 2026")).toHaveAttribute("aria-selected", "true")
    expect(selected("Friday, November 20, 2026")).toHaveAttribute("aria-selected", "true")
    expect(selected("Saturday, November 21, 2026")).toHaveAttribute("aria-selected", "false")
  })

  it("moves by day, week and month from the keyboard and picks with Enter", async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<RangeCalendar from="" to="" today={today} onSelect={onSelect} />)

    await user.click(screen.getByRole("button", { name: "Thursday, November 19, 2026" }))
    await user.keyboard("{ArrowRight}")
    expect(screen.getByRole("button", { name: "Friday, November 20, 2026" })).toHaveFocus()
    await user.keyboard("{ArrowDown}")
    expect(screen.getByRole("button", { name: "Friday, November 27, 2026" })).toHaveFocus()
    await user.keyboard("{End}")
    expect(screen.getByRole("button", { name: "Saturday, November 28, 2026" })).toHaveFocus()

    await user.keyboard("{PageDown}")
    expect(screen.getByRole("grid", { name: "December 2026" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Monday, December 28, 2026" })).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(onSelect).toHaveBeenCalledWith({ from: "2026-11-19", to: "2026-12-28" })
  })

  it("clamps PageUp to the end of a shorter month", async () => {
    const user = userEvent.setup()
    render(<RangeCalendar from="2026-03-31" to="2026-03-31" today={today} onSelect={vi.fn()} />)

    screen.getByRole("button", { name: "Tuesday, March 31, 2026" }).focus()
    await user.keyboard("{PageUp}")

    expect(screen.getByRole("button", { name: "Saturday, February 28, 2026" })).toHaveFocus()
  })
})
