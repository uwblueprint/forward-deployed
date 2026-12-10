import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DatePicker, type DatePickerProps } from "./date-picker"

function Picker(props: Partial<DatePickerProps> & { onPick?: (value: string) => void }) {
  const { onPick, value: initial = "", ...rest } = props
  const [value, setValue] = useState(initial)
  return (
    <DatePicker
      label="Start date"
      value={value}
      onChange={(next) => {
        setValue(next)
        onPick?.(next)
      }}
      {...rest}
    />
  )
}

const day = (name: string) => screen.getByRole("button", { name })

beforeEach(() => {
  // Only the clock is faked, so user-event's timers still run.
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-11-19T15:00:00Z"))
})
afterEach(() => vi.useRealTimers())

describe("DatePicker", () => {
  it("shows the chosen day in the Figma format, or a placeholder", () => {
    const { rerender } = render(<DatePicker label="Start date" value="" onChange={vi.fn()} />)
    expect(screen.getByRole("button", { name: "Start date" })).toHaveTextContent("Select date")

    rerender(<DatePicker label="Start date" value="2026-11-21" onChange={vi.fn()} />)
    expect(screen.getByRole("button", { name: "Start date, Nov 21, 2026" })).toHaveTextContent("Nov 21, 2026")
  })

  it("opens on the chosen day's month with that day selected and focused, and picks a day by mouse", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Picker value="2027-02-10" onPick={onPick} />)

    await user.click(screen.getByRole("button", { name: "Start date, Feb 10, 2027" }))
    const dialog = await screen.findByRole("dialog", { name: "Choose start date" })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole("grid", { name: "February 2027" })).toBeInTheDocument()
    await waitFor(() => expect(day("Wednesday, February 10, 2027")).toHaveFocus())
    expect(day("Wednesday, February 10, 2027").closest("td")).toHaveAttribute("aria-selected", "true")
    expect(day("Wednesday, February 10, 2027")).toHaveAttribute("tabindex", "0")
    expect(day("Thursday, February 11, 2027")).toHaveAttribute("tabindex", "-1")

    await user.click(day("Friday, February 19, 2027"))
    expect(onPick).toHaveBeenCalledWith("2027-02-19")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    const trigger = screen.getByRole("button", { name: "Start date, Feb 19, 2027" })
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it("opens on today, marked as the current date, when nothing is chosen", async () => {
    const user = userEvent.setup()
    render(<Picker timeZone="America/Toronto" />)

    await user.click(screen.getByRole("button", { name: "Start date" }))
    expect(await screen.findByRole("grid", { name: "November 2026" })).toBeInTheDocument()
    const today = day("Thursday, November 19, 2026")
    expect(today).toHaveAttribute("aria-current", "date")
    await waitFor(() => expect(today).toHaveFocus())
  })

  it("moves by day, week, month and year from the keyboard and picks with Enter or Space", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Picker value="2026-11-19" onPick={onPick} />)

    screen.getByRole("button", { name: "Start date, Nov 19, 2026" }).focus()
    await user.keyboard("{Enter}")
    await waitFor(() => expect(day("Thursday, November 19, 2026")).toHaveFocus())

    await user.keyboard("{ArrowRight}")
    expect(day("Friday, November 20, 2026")).toHaveFocus()
    expect(day("Friday, November 20, 2026")).toHaveAttribute("tabindex", "0")
    await user.keyboard("{ArrowDown}")
    expect(day("Friday, November 27, 2026")).toHaveFocus()
    await user.keyboard("{ArrowLeft}{ArrowUp}")
    expect(day("Thursday, November 19, 2026")).toHaveFocus()
    await user.keyboard("{Home}")
    expect(day("Sunday, November 15, 2026")).toHaveFocus()
    await user.keyboard("{End}")
    expect(day("Saturday, November 21, 2026")).toHaveFocus()

    await user.keyboard("{PageDown}")
    expect(screen.getByRole("grid", { name: "December 2026" })).toBeInTheDocument()
    expect(day("Monday, December 21, 2026")).toHaveFocus()
    await user.keyboard("{PageUp}{PageUp}")
    expect(screen.getByRole("grid", { name: "October 2026" })).toBeInTheDocument()
    expect(day("Wednesday, October 21, 2026")).toHaveFocus()
    await user.keyboard("{Shift>}{PageDown}{/Shift}")
    expect(screen.getByRole("grid", { name: "October 2027" })).toBeInTheDocument()
    expect(day("Thursday, October 21, 2027")).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(onPick).toHaveBeenLastCalledWith("2027-10-21")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    const trigger = screen.getByRole("button", { name: "Start date, Oct 21, 2027" })
    await waitFor(() => expect(trigger).toHaveFocus())

    await user.keyboard("{Enter}")
    await waitFor(() => expect(day("Thursday, October 21, 2027")).toHaveFocus())
    await user.keyboard("{ArrowRight}[Space]")
    expect(onPick).toHaveBeenLastCalledWith("2027-10-22")
  })

  it("clamps PageUp to the end of a shorter month", async () => {
    const user = userEvent.setup()
    render(<Picker value="2026-03-31" />)

    await user.click(screen.getByRole("button", { name: "Start date, Mar 31, 2026" }))
    await waitFor(() => expect(day("Tuesday, March 31, 2026")).toHaveFocus())
    await user.keyboard("{PageUp}")
    expect(day("Saturday, February 28, 2026")).toHaveFocus()
  })

  it("closes on Escape without picking and returns focus to the field", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Picker value="2026-11-19" onPick={onPick} />)

    const trigger = screen.getByRole("button", { name: "Start date, Nov 19, 2026" })
    await user.click(trigger)
    await waitFor(() => expect(day("Thursday, November 19, 2026")).toHaveFocus())
    await user.keyboard("{ArrowRight}{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    expect(onPick).not.toHaveBeenCalled()
  })

  it("turns the page with the month buttons, keeping one tab stop", async () => {
    const user = userEvent.setup()
    render(<Picker value="2026-11-19" />)

    await user.click(screen.getByRole("button", { name: "Start date, Nov 19, 2026" }))
    await user.click(await screen.findByRole("button", { name: "Next month" }))
    expect(screen.getByRole("grid", { name: "December 2026" })).toBeInTheDocument()
    expect(day("Tuesday, December 1, 2026")).toHaveAttribute("tabindex", "0")
    await user.click(screen.getByRole("button", { name: "Previous month" }))
    await user.click(screen.getByRole("button", { name: "Previous month" }))
    expect(screen.getByRole("grid", { name: "October 2026" })).toBeInTheDocument()
  })

  it("won't pick or reach a day before min, and opens on min when today is earlier", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Picker min="2027-01-15" onPick={onPick} />)

    await user.click(screen.getByRole("button", { name: "Start date" }))
    expect(await screen.findByRole("grid", { name: "January 2027" })).toBeInTheDocument()
    const first = day("Friday, January 15, 2027")
    await waitFor(() => expect(first).toHaveFocus())
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDisabled()

    const before = day("Thursday, January 14, 2027")
    expect(before).toHaveAttribute("aria-disabled", "true")
    await user.click(before)
    expect(onPick).not.toHaveBeenCalled()

    first.focus()
    await user.keyboard("{ArrowLeft}{ArrowUp}{PageUp}")
    expect(first).toHaveFocus()
    await user.keyboard("{ArrowRight}{Enter}")
    expect(onPick).toHaveBeenCalledWith("2027-01-16")
  })

  it("won't pick a day after max", async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    render(<Picker value="2026-11-19" max="2026-11-20" onPick={onPick} />)

    await user.click(screen.getByRole("button", { name: "Start date, Nov 19, 2026" }))
    expect(await screen.findByRole("button", { name: "Next month" })).toBeDisabled()
    await user.click(day("Saturday, November 21, 2026"))
    expect(onPick).not.toHaveBeenCalled()
    await user.keyboard("{ArrowDown}")
    expect(day("Friday, November 20, 2026")).toHaveFocus()
  })

  it("passes the field's error state and description to the button, and can be disabled", () => {
    render(
      <>
        <DatePicker label="Start date" value="" onChange={vi.fn()} aria-invalid aria-describedby="start-error" />
        <p id="start-error">Enter a start date and time</p>
        <DatePicker label="End date" value="" onChange={vi.fn()} disabled />
      </>
    )
    const start = screen.getByRole("button", { name: "Start date" })
    expect(start).toHaveAttribute("aria-invalid", "true")
    expect(start).toHaveAccessibleDescription("Enter a start date and time")
    expect(screen.getByRole("button", { name: "End date" })).toBeDisabled()
  })
})
