import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { NO_REPEAT, RepeatEnds, repeatDraftError, repeatInput, RepeatSelect, type RepeatDraft } from "./RepeatFields"

// 9:00–12:00 Eastern.
const first = { starts_at: "2099-01-05T14:00:00.000Z", ends_at: "2099-01-05T17:00:00.000Z", registration_deadline: null }
const weekly: RepeatDraft = { ...NO_REPEAT, frequency: "weekly" }

describe("repeatInput and repeatDraftError", () => {
  it("doesn't repeat by default", () => {
    expect(repeatInput(NO_REPEAT)).toBeNull()
    expect(repeatDraftError(NO_REPEAT, null)).toBeNull()
  })

  it("ends after a number of events or on a date", () => {
    expect(repeatInput(weekly)).toEqual({ frequency: "weekly", count: 4 })
    expect(repeatInput({ ...weekly, ends: "on", untilDate: "2099-02-01" })).toEqual({
      frequency: "weekly",
      untilDate: "2099-02-01",
    })
  })

  it("checks the count, the date and the series against the first date", () => {
    expect(repeatDraftError({ ...weekly, count: "1" }, first)).toBe("Enter a number of events from 2 to 52")
    expect(repeatDraftError({ ...weekly, count: "x" }, first)).toBe("Enter a number of events from 2 to 52")
    expect(repeatDraftError({ ...weekly, ends: "on", untilDate: "" }, first)).toBe("Enter the date the repeats end")
    expect(repeatDraftError({ ...weekly, ends: "on", untilDate: "2099-01-01" }, first)).toBe(
      "Choose an end date after the event's first date"
    )
    expect(repeatDraftError(weekly, first)).toBeNull()
  })
})

describe("RepeatSelect", () => {
  it("offers the Figma frequencies", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<RepeatSelect value={NO_REPEAT} onChange={onChange} />)

    expect(screen.getByRole("combobox", { name: "Repeats" })).toHaveTextContent("Does not repeat")
    await user.click(screen.getByRole("combobox", { name: "Repeats" }))
    for (const name of ["Does not repeat", "Daily", "Weekly", "Every 2 weeks", "Monthly"]) {
      expect(await screen.findByRole("option", { name })).toBeInTheDocument()
    }
    await user.click(screen.getByRole("option", { name: "Every 2 weeks" }))
    expect(onChange).toHaveBeenCalledWith({ ...NO_REPEAT, frequency: "biweekly" })
  })
})

describe("RepeatEnds", () => {
  it("says how many events saving creates", () => {
    render(<RepeatEnds value={{ ...weekly, count: "3" }} first={first} onChange={vi.fn()} />)
    expect(screen.getByRole("group", { name: "Ends" })).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Number of events" })).toHaveAccessibleDescription(
      /Creates 3 events, the last on .*Jan.* 19, 2099\. Each date gets its own sign-ups\./
    )
    expect(screen.getByRole("button", { name: "Repeats end on" })).toBeDisabled()
  })

  it("picks the end date from a calendar that starts at the first date", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(
      <RepeatEnds
        value={{ ...weekly, ends: "on", untilDate: "2099-01-20" }}
        first={first}
        minDate="2099-01-05"
        onChange={onChange}
      />
    )
    await user.click(screen.getByRole("button", { name: "Repeats end on, Jan 20, 2099" }))
    expect(await screen.findByRole("button", { name: "Sunday, January 4, 2099" })).toHaveAttribute("aria-disabled", "true")
    await user.click(screen.getByRole("button", { name: "Monday, January 26, 2099" }))
    expect(onChange).toHaveBeenCalledWith({ ...weekly, ends: "on", untilDate: "2099-01-26" })
  })

  it("switches to ending on a date", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<RepeatEnds value={weekly} first={null} onChange={onChange} />)
    await user.click(screen.getByRole("radio", { name: "On" }))
    expect(onChange).toHaveBeenCalledWith({ ...weekly, ends: "on" })
  })

  it("shows its error", () => {
    render(<RepeatEnds value={weekly} first={first} error="Enter a number of events from 2 to 52" onChange={vi.fn()} />)
    expect(screen.getByText("Enter a number of events from 2 to 52")).toBeInTheDocument()
    expect(screen.getByRole("textbox", { name: "Number of events" })).toHaveAttribute("aria-invalid", "true")
  })
})
