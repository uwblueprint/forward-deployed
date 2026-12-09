import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { LocationPill } from "./LocationPill"

describe("LocationPill", () => {
  it("shows the place with a map link that opens in a new tab", () => {
    render(<LocationPill location="12 King St, Waterloo" />)
    expect(screen.getByText("12 King St, Waterloo")).toBeInTheDocument()
    const link = screen.getByRole("link", { name: "Open 12 King St, Waterloo in Google Maps (opens in a new tab)" })
    expect(link).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=12%20King%20St%2C%20Waterloo")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
  })

  it("says so when there is no place yet, with no link", () => {
    render(<LocationPill location={null} />)
    expect(screen.getByText("Location to be announced")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})
