import { useState } from "react"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { NO_FILTERS, type FilterOptions, type VolunteerFilters } from "../utils/volunteerFilters"
import { VolunteerFilterMenu } from "./VolunteerFilterMenu"

const options: FilterOptions = {
  locations: ["Kitchener, ON", "Waterloo, ON"],
  skills: ["Cooking", "Driving"],
  questions: [{ id: "q1", question: "Do you drive?", fieldType: "checkbox", values: ["No", "Yes"] }],
}

function Harness({ onChange }: { onChange?: (filters: VolunteerFilters) => void }) {
  const [filters, setFilters] = useState(NO_FILTERS)
  return (
    <VolunteerFilterMenu
      filters={filters}
      options={options}
      onChange={(next) => {
        setFilters(next)
        onChange?.(next)
      }}
    />
  )
}

// Opens a submenu from the keyboard, as its items are reached the same way.
async function openSub(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const trigger = await screen.findByRole("menuitem", { name })
  act(() => trigger.focus())
  await user.keyboard("{ArrowRight}")
}

async function tick(user: ReturnType<typeof userEvent.setup>, name: string) {
  const item = await screen.findByRole("menuitemcheckbox", { name })
  act(() => item.focus())
  await user.keyboard("{Enter}")
}

// Base UI blocks pointer events on the parent menu while a submenu opens; a
// real pointer moves on, but user-event would refuse the next click.
const setup = () => userEvent.setup({ pointerEventsCheck: 0 })

describe("VolunteerFilterMenu", () => {
  it("lists the Figma categories under Filter by", async () => {
    const user = setup()
    render(<Harness />)
    await user.click(screen.getByRole("button", { name: "Filters" }))

    await screen.findByRole("menu")
    for (const name of ["Status", "Availability", "Location", "Skills", "Custom fields"]) {
      expect(screen.getByRole("menuitem", { name: new RegExp(name) })).toBeInTheDocument()
    }
    expect(screen.getByRole("menuitem", { name: /Clear filters/ })).toHaveAttribute("aria-disabled", "true")
  })

  it("ticks a status, counts it on the button, and clears it", async () => {
    const user = setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.click(screen.getByRole("button", { name: "Filters" }))

    await openSub(user, /Status/)
    await tick(user, "Active")
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_FILTERS, statuses: ["approved"] })
    expect(screen.getByRole("menuitemcheckbox", { name: "Active" })).toHaveAttribute("aria-checked", "true")
    expect(screen.getByRole("button", { name: "Filters, 1 applied" })).toBeInTheDocument()

    await user.click(screen.getByRole("menuitem", { name: /Clear filters/ }))
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(NO_FILTERS))
  })

  it("filters on an answer to the organization's own question", async () => {
    const user = setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.click(screen.getByRole("button", { name: "Filters" }))

    await openSub(user, /Custom fields/)
    await openSub(user, /Do you drive\?/)
    await tick(user, "Yes")
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_FILTERS, answers: { q1: ["Yes"] } })
  })

  it("narrows the categories by the search box", async () => {
    const user = setup()
    render(<Harness />)
    await user.click(screen.getByRole("button", { name: "Filters" }))

    await user.type(await screen.findByRole("searchbox", { name: "Filter" }), "loc")
    expect(screen.getByRole("menuitem", { name: /Location/ })).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: /Status/ })).not.toBeInTheDocument()
  })

  it("clears with Ctrl+X or ⌘X right after opening, while focus is in the empty search box", async () => {
    const user = setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.click(screen.getByRole("button", { name: "Filters" }))
    await openSub(user, /Status/)
    await tick(user, "Active")
    await user.keyboard("{Escape}{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())

    await user.click(screen.getByRole("button", { name: "Filters, 1 applied" }))
    const search = await screen.findByRole("searchbox", { name: "Filter" })
    act(() => search.focus())
    await user.keyboard("{Control>}x{/Control}")
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(NO_FILTERS))
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument()

    await openSub(user, /Skills/)
    await tick(user, "Cooking")
    await user.keyboard("{Meta>}x{/Meta}")
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(NO_FILTERS))
  })

  it("lets Ctrl+X cut text selected in the search box instead of clearing", async () => {
    const user = setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.click(screen.getByRole("button", { name: "Filters" }))
    await openSub(user, /Status/)
    await tick(user, "Active")
    await user.keyboard("{Escape}")

    const search = await screen.findByRole("searchbox", { name: "Filter" })
    await user.type(search, "sta")
    act(() => (search as HTMLInputElement).setSelectionRange(0, 3))
    onChange.mockClear()
    await user.keyboard("{Control>}x{/Control}")
    expect(onChange).not.toHaveBeenCalled()
  })
})
