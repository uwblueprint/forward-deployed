import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  ApplicationStatusChip,
  Breadcrumbs,
  DetailList,
  DetailRow,
  DocumentLink,
  InitialsAvatar,
  TagList,
  VolunteerStatusChip,
  initialsOf,
} from "."

describe("initialsOf", () => {
  it.each([
    ["Zara Ali", "ZA"],
    ["  maya   chen ", "MC"],
    ["Mary Jane Watson", "MW"],
    ["Cher", "C"],
    ["someone@example.com", "S"],
    ["", "?"],
    ["   ", "?"],
  ])("%j -> %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials)
  })
})

describe("InitialsAvatar", () => {
  it("is hidden from assistive tech, since the name is always beside it", () => {
    const { container } = render(<InitialsAvatar name="Zara Ali" />)
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true")
    expect(container).toHaveTextContent("ZA")
  })

  it.each(["sm", "md", "lg"] as const)("shows the initials at size %s", (size) => {
    const { container } = render(<InitialsAvatar name="Zara Ali" size={size} />)
    expect(container).toHaveTextContent("ZA")
  })

  it("keeps the initials showing while a photo has not loaded, and stays hidden", () => {
    // jsdom never loads images, which is the same as a slow or broken photo.
    const { container } = render(<InitialsAvatar name="Zara Ali" src="https://example.com/zara.jpg" />)
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true")
    expect(container).toHaveTextContent("ZA")
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })
})

describe("VolunteerStatusChip", () => {
  it.each([
    ["pending", "Pending", "info"],
    ["approved", "Active", "success"],
    ["rejected", "Rejected", "danger"],
  ] as const)("%s reads %s in the %s tone", (status, label, tone) => {
    render(<VolunteerStatusChip status={status} />)
    expect(screen.getByText(label)).toHaveAttribute("data-tone", tone)
  })
})

describe("ApplicationStatusChip", () => {
  it.each([
    ["pending", "New", "info"],
    ["approved", "Approved", "success"],
    ["rejected", "Rejected", "danger"],
  ] as const)("%s reads %s in the %s tone", (status, label, tone) => {
    render(<ApplicationStatusChip status={status} />)
    expect(screen.getByText(label)).toHaveAttribute("data-tone", tone)
  })
})

describe("DocumentLink", () => {
  it("opens the file in a new tab and says so", () => {
    render(<DocumentLink href="/files/resume" name="View resume" detail="PDF" />)
    const link = screen.getByRole("link", { name: "View resume, PDF (opens in a new tab)" })
    expect(link).toHaveAttribute("href", "/files/resume")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
  })
})

describe("Breadcrumbs", () => {
  const items = [{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Applications", href: "/admin/applications" }, { label: "Zara Ali" }]

  it("links the parents and marks the last item as the current page", () => {
    render(<Breadcrumbs items={items} />)
    expect(screen.getByRole("link", { name: "Volunteers" })).toHaveAttribute("href", "/admin/volunteers")
    expect(screen.getByRole("link", { name: "Applications" })).toHaveAttribute("href", "/admin/applications")
    expect(screen.getByText("Zara Ali")).toHaveAttribute("aria-current", "page")
    expect(screen.queryByRole("link", { name: "Zara Ali" })).not.toBeInTheDocument()
  })

  it("points the back arrow at the nearest parent", () => {
    render(<Breadcrumbs items={items} />)
    expect(screen.getByRole("link", { name: "Back to Applications" })).toHaveAttribute("href", "/admin/applications")
  })

  it("has no back arrow when nothing links anywhere", () => {
    render(<Breadcrumbs items={[{ label: "Volunteers" }, { label: "Directory" }]} />)
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})

describe("DetailRow", () => {
  it("shows a dash for a missing value", () => {
    render(
      <DetailList>
        <DetailRow label="Phone">{null}</DetailRow>
        <DetailRow label="Location">Waterloo, ON</DetailRow>
      </DetailList>,
    )
    expect(screen.getByText("Phone").nextElementSibling).toHaveTextContent("—")
    expect(screen.getByText("Location").nextElementSibling).toHaveTextContent("Waterloo, ON")
  })
})

describe("TagList", () => {
  it("lists each item, or the empty text with none", () => {
    const { rerender } = render(<TagList items={["Tutoring", "Coding"]} />)
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Tutoring", "Coding"])

    rerender(<TagList items={[]} empty="None listed." />)
    expect(screen.queryByRole("list")).not.toBeInTheDocument()
    expect(screen.getByText("None listed.")).toBeInTheDocument()
  })
})
