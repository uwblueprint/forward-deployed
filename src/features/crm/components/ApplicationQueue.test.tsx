import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { ApplicationSummary } from "../api/applicationReview"
import { ApplicationQueue } from "./ApplicationQueue"

const NOW = Date.parse("2026-11-20T15:00:00.000Z")
const daysAgo = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString()

function application(
  id: string,
  status: ApplicationSummary["status"],
  submittedDaysAgo: number,
  name: [string, string],
): ApplicationSummary {
  return {
    id,
    status,
    submittedAt: daysAgo(submittedDaysAgo),
    reviewedAt: status === "pending" ? null : daysAgo(0),
    volunteerId: `v-${id}`,
    applicant: { first_name: name[0], last_name: name[1], email: `${name[0].toLowerCase()}@example.com` },
  } as ApplicationSummary
}

const applications = [
  application("a1", "pending", 9, ["Nora", "Ellis"]),
  application("a2", "pending", 7, ["Ethan", "Park"]),
  application("a3", "pending", 0, ["Maya", "Patel"]),
  application("a4", "approved", 30, ["Liam", "Brooks"]),
  application("a5", "rejected", 12, ["Zoe", "Nguyen"]),
]

function rowFor(name: string) {
  return screen.getByRole("link", { name }).closest("tr")!
}

function names() {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(within(row).getAllByRole("cell")[0]).getByRole("link").textContent)
}

describe("ApplicationQueue", () => {
  it("counts each status on its tab", () => {
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "All 5",
      "Pending 3",
      "Approved 1",
      "Rejected 1",
    ])
  })

  it("narrows the list to the chosen status", async () => {
    const user = userEvent.setup()
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(names()).toHaveLength(5)

    await user.click(screen.getByRole("tab", { name: /Rejected/ }))
    expect(names()).toEqual(["Zoe Nguyen"])
    expect(screen.getByText("Showing 1 of 1 applications")).toBeInTheDocument()

    await user.click(screen.getByRole("tab", { name: /All/ }))
    expect(names()).toHaveLength(5)
  })

  it("shows how long a pending application has waited, and nothing for a decided one", () => {
    render(<ApplicationQueue applications={applications} now={NOW} />)
    const waiting = (name: string) => within(rowFor(name)).getAllByRole("cell")[4].textContent
    expect(waiting("Nora Ellis")).toBe("9 days")
    expect(waiting("Ethan Park")).toBe("7 days")
    expect(waiting("Maya Patel")).toBe("Today")
    expect(waiting("Liam Brooks")).toBe("—")
    expect(waiting("Zoe Nguyen")).toBe("—")
  })

  it("flags only pending applications that have waited more than 7 days", async () => {
    const user = userEvent.setup()
    render(<ApplicationQueue applications={applications} now={NOW} />)
    // Nora (9 days). Ethan is at exactly 7, and Zoe's 12 days ended in a decision.
    expect(screen.getByRole("status")).toHaveTextContent("1 application has waited more than 7 days.")

    await user.click(within(screen.getByRole("status")).getByRole("button", { name: "View" }))
    expect(screen.getByRole("tab", { name: /Pending/ })).toHaveAttribute("aria-selected", "true")
    expect(names()).toEqual(["Nora Ellis", "Ethan Park", "Maya Patel"])
  })

  it("says nothing when no application is overdue", () => {
    render(<ApplicationQueue applications={applications.slice(1)} now={NOW} />)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("links each row to its application and falls back to the email with no name", () => {
    const unnamed = { ...application("a9", "pending", 1, ["", ""]), applicant: { first_name: null, last_name: null, email: "anon@example.com" } } as ApplicationSummary
    render(<ApplicationQueue applications={[applications[0], unnamed]} now={NOW} />)
    expect(screen.getByRole("link", { name: "Nora Ellis" })).toHaveAttribute("href", "/admin/applications/a1")
    expect(screen.getByRole("link", { name: "Open Nora Ellis's application" })).toHaveAttribute("href", "/admin/applications/a1")
    expect(screen.getByRole("link", { name: "anon@example.com" })).toHaveAttribute("href", "/admin/applications/a9")
  })
})
