import { render, screen } from "@testing-library/react"
import { CheckIcon, ChevronDownIcon } from "lucide-react"
import { describe, expect, it } from "vitest"

import { CountBadge, StatusChip, TagList } from "."

describe("StatusChip", () => {
  it("is a neutral, small chip unless told otherwise", () => {
    render(<StatusChip>Draft</StatusChip>)
    const chip = screen.getByText("Draft")
    expect(chip).toHaveAttribute("data-tone", "neutral")
    expect(chip).toHaveAttribute("data-size", "sm")
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it.each(["neutral", "brand", "info", "success", "warning", "danger"] as const)("takes the %s tone", (tone) => {
    render(<StatusChip tone={tone}>Label</StatusChip>)
    expect(screen.getByText("Label")).toHaveAttribute("data-tone", tone)
  })

  it.each(["sm", "md", "lg"] as const)("takes the %s size", (size) => {
    render(<StatusChip size={size}>Label</StatusChip>)
    expect(screen.getByText("Label")).toHaveAttribute("data-size", size)
  })

  it("keeps its icons out of the accessible text, so the words carry the status", () => {
    const { container } = render(
      <StatusChip tone="success" icon={CheckIcon} trailingIcon={ChevronDownIcon}>
        Approved
      </StatusChip>
    )
    const icons = container.querySelectorAll("svg")
    expect(icons).toHaveLength(2)
    icons.forEach((icon) => expect(icon).toHaveAttribute("aria-hidden", "true"))
    expect(screen.getByText("Approved")).toHaveTextContent(/^Approved$/)
  })

  it("is a link, named by its label, when given an href", () => {
    render(
      <StatusChip tone="brand" href="/admin/applications">
        2 Awaiting Review
      </StatusChip>
    )
    expect(screen.getByRole("link", { name: "2 Awaiting Review" })).toHaveAttribute("href", "/admin/applications")
  })
})

describe("CountBadge", () => {
  it("shows the count and marks the selected one", () => {
    const { rerender } = render(<CountBadge count={3} />)
    expect(screen.getByText("3")).not.toHaveAttribute("data-selected")

    rerender(<CountBadge count={3} selected />)
    expect(screen.getByText("3")).toHaveAttribute("data-selected", "true")
  })
})

describe("TagList", () => {
  it("renders each tag as a neutral chip", () => {
    render(<TagList items={["Tutoring", "Coding"]} />)
    const items = screen.getAllByRole("listitem")
    expect(items.map((item) => item.textContent)).toEqual(["Tutoring", "Coding"])
    items.forEach((item) => expect(item.firstElementChild).toHaveAttribute("data-tone", "neutral"))
  })
})
