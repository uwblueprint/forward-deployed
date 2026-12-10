import { screen, within } from "@testing-library/react"
import type userEvent from "@testing-library/user-event"

const longDay = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

/**
 * Test helper: opens the date field named `field` (a DatePicker), turns the
 * calendar to `day`'s month with its arrows and clicks the day, as a person
 * would. `day` is "YYYY-MM-DD".
 */
export async function pickDate(
  user: ReturnType<typeof userEvent.setup>,
  field: string | RegExp,
  day: string,
  scope: HTMLElement = document.body
) {
  await user.click(within(scope).getByRole("button", { name: field }))
  const target = day.slice(0, 7)
  for (let turns = 0; turns < 48; turns++) {
    const grid = await screen.findByRole("grid")
    // The month's own 1st: leading days come from the previous month's end, so the first "-01" is it.
    const shown = grid.querySelector("[data-day$='-01']")?.getAttribute("data-day")?.slice(0, 7) ?? target
    if (shown === target) break
    await user.click(screen.getByRole("button", { name: shown < target ? "Next month" : "Previous month" }))
  }
  await user.click(screen.getByRole("button", { name: longDay.format(new Date(`${day}T00:00:00Z`)) }))
}
