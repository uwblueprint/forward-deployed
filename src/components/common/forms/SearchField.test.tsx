import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SearchField } from "./SearchField"

function ControlledSearch({ onValueChange }: { onValueChange?: (value: string) => void }) {
  const [query, setQuery] = useState("")
  return (
    <>
      <SearchField
        aria-label="Search events"
        placeholder="Search events"
        value={query}
        onValueChange={(value) => {
          setQuery(value)
          onValueChange?.(value)
        }}
      />
      <output>{query}</output>
    </>
  )
}

describe("SearchField", () => {
  it("is a named searchbox", () => {
    render(<SearchField aria-label="Search volunteers" placeholder="Search volunteers..." />)

    const box = screen.getByRole("searchbox", { name: "Search volunteers" })
    expect(box).toHaveAttribute("placeholder", "Search volunteers...")
  })

  it("reports typing through onValueChange and onChange", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onValueChange = vi.fn()
    render(<SearchField aria-label="Search" onChange={onChange} onValueChange={onValueChange} />)

    await user.type(screen.getByRole("searchbox", { name: "Search" }), "ab")

    expect(onValueChange).toHaveBeenLastCalledWith("ab")
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.lastCall?.[0].target.value).toBe("ab")
  })

  it("shows a clear button only while there is text", async () => {
    const user = userEvent.setup()
    render(<ControlledSearch />)

    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument()
    await user.type(screen.getByRole("searchbox"), "gala")
    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument()
  })

  it("clears a controlled field, tells the parent and keeps focus in the field", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<ControlledSearch onValueChange={onValueChange} />)
    const box = screen.getByRole("searchbox", { name: "Search events" })

    await user.type(box, "gala")
    await user.click(screen.getByRole("button", { name: "Clear search" }))

    expect(box).toHaveValue("")
    expect(onValueChange).toHaveBeenLastCalledWith("")
    expect(screen.getByRole("status")).toHaveTextContent("")
    expect(box).toHaveFocus()
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument()
  })

  it("clears through onChange alone, as a plain input would", async () => {
    const user = userEvent.setup()
    function OnChangeOnly() {
      const [query, setQuery] = useState("beach")
      return <SearchField aria-label="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
    }
    render(<OnChangeOnly />)

    await user.click(screen.getByRole("button", { name: "Clear search" }))

    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveValue("")
  })

  it("works uncontrolled", async () => {
    const user = userEvent.setup()
    render(<SearchField aria-label="Search" defaultValue="lake" />)
    const box = screen.getByRole("searchbox", { name: "Search" })

    expect(box).toHaveValue("lake")
    await user.type(box, "s")
    expect(box).toHaveValue("lakes")
    await user.click(screen.getByRole("button", { name: "Clear search" }))
    expect(box).toHaveValue("")
  })

  it("can be a plain text box with its own clear label, and clearing does not submit its form", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <SearchField type="text" aria-label="Search locations" clearLabel="Clear location search" defaultValue="Kit" />
      </form>
    )

    expect(screen.getByRole("textbox", { name: "Search locations" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Clear location search" }))
    expect(onSubmit).not.toHaveBeenCalled()

    await user.type(screen.getByRole("textbox", { name: "Search locations" }), "Waterloo{Enter}")
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it("offers no clear button when disabled or read-only", () => {
    const { rerender } = render(<SearchField aria-label="Search" value="beach" onChange={() => {}} disabled />)
    expect(screen.getByRole("searchbox", { name: "Search" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument()

    rerender(<SearchField aria-label="Search" value="beach" readOnly />)
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument()
  })

  it("forwards a ref to the input", () => {
    const ref = { current: null as HTMLInputElement | null }
    render(<SearchField aria-label="Search" ref={ref} />)
    expect(ref.current).toBe(screen.getByRole("searchbox", { name: "Search" }))
  })
})
