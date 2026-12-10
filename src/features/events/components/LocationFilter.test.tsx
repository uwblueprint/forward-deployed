import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { recentLocationsKey } from "../utils/locationSuggestions"
import { LocationFilter } from "./LocationFilter"

const eventLocations = ["Town Square, 456 Music Way", "Waterloo Park"]

function renderFilter(props: Partial<React.ComponentProps<typeof LocationFilter>> = {}) {
  const onChoose = vi.fn()
  const view = render(
    <LocationFilter
      value=""
      eventLocations={eventLocations}
      profileLocation="Waterloo, ON"
      userId="user-1"
      onChoose={onChoose}
      {...props}
    />
  )
  return { ...view, onChoose }
}

function list(name: string) {
  return screen.getByRole("list", { name })
}

function rows(name: string) {
  return within(list(name))
    .getAllByRole("button")
    .map((button) => button.textContent)
}

afterEach(() => {
  localStorage.clear()
})

describe("LocationFilter", () => {
  it("suggests the volunteer's own location first, then the places with events", async () => {
    const user = userEvent.setup()
    renderFilter()

    await user.click(screen.getByRole("button", { name: "Location" }))

    expect(rows("Recently used")).toEqual(["Waterloo, ON"])
    expect(rows("Places with events")).toEqual(eventLocations)
    expect(screen.queryByRole("button", { name: /current location/i })).not.toBeInTheDocument()
  })

  it("remembers picks per account, most recent first", async () => {
    const user = userEvent.setup()
    const { onChoose, unmount } = renderFilter()

    await user.click(screen.getByRole("button", { name: "Location" }))
    await user.click(screen.getByRole("button", { name: "Waterloo Park" }))
    expect(onChoose).toHaveBeenLastCalledWith("Waterloo Park")
    await user.click(screen.getByRole("button", { name: "Location" }))
    await user.type(screen.getByRole("textbox", { name: "Search locations" }), "Guelph{Enter}")
    expect(onChoose).toHaveBeenLastCalledWith("Guelph")

    await user.click(screen.getByRole("button", { name: "Location" }))
    // A place with events that was picked moves up to Recently used.
    expect(rows("Recently used")).toEqual(["Waterloo, ON", "Guelph", "Waterloo Park"])
    expect(rows("Places with events")).toEqual(["Town Square, 456 Music Way"])
    expect(JSON.parse(localStorage.getItem(recentLocationsKey("user-1")) ?? "[]")).toEqual(["Guelph", "Waterloo Park"])
    unmount()

    // Someone else signing in on the same browser doesn't see them.
    renderFilter({ userId: "user-2", profileLocation: null })
    await user.click(screen.getByRole("button", { name: "Location" }))
    expect(screen.queryByRole("list", { name: "Recently used" })).not.toBeInTheDocument()
  })

  it("narrows the lists while typing and offers to search for the typed place", async () => {
    const user = userEvent.setup()
    const { onChoose } = renderFilter()

    await user.click(screen.getByRole("button", { name: "Location" }))
    await user.type(screen.getByRole("textbox", { name: "Search locations" }), "water")

    expect(rows("Recently used")).toEqual(["Waterloo, ON"])
    expect(rows("Places with events")).toEqual(["Waterloo Park"])
    await user.click(screen.getByRole("button", { name: "Search for “water”" }))
    expect(onChoose).toHaveBeenLastCalledWith("water")
  })

  it("moves through the rows with the arrow keys", async () => {
    const user = userEvent.setup()
    const { onChoose } = renderFilter()

    screen.getByRole("button", { name: "Location" }).focus()
    await user.keyboard("{Enter}")
    const search = await screen.findByRole("textbox", { name: "Search locations" })
    expect(search).toHaveFocus()

    await user.keyboard("{ArrowDown}")
    expect(screen.getByRole("button", { name: "Waterloo, ON" })).toHaveFocus()
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowUp}")
    expect(screen.getByRole("button", { name: "Town Square, 456 Music Way" })).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(onChoose).toHaveBeenLastCalledWith("Town Square, 456 Music Way")
  })

  it("shows the chosen location on the button and clears it with Any location", async () => {
    const user = userEvent.setup()
    const { onChoose } = renderFilter({ value: "Waterloo Park" })

    await user.click(screen.getByRole("button", { name: "Waterloo Park" }))
    expect(screen.getByRole("button", { name: "Waterloo Park", pressed: true })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Any location" }))
    expect(onChoose).toHaveBeenLastCalledWith("")
  })

  it("says so when there is nothing to suggest", async () => {
    const user = userEvent.setup()
    renderFilter({ eventLocations: [], profileLocation: null })

    await user.click(screen.getByRole("button", { name: "Location" }))
    expect(screen.getByText("No locations yet. Type a place and press Enter.")).toBeInTheDocument()
  })
})
