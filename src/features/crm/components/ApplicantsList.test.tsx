import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { ApplicationSummary } from "../api/applicationReview"
import { ApplicantsList } from "./ApplicantsList"

const NOW = Date.parse("2026-11-20T15:00:00.000Z")
const daysAgo = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString()

function application(id: string, first: string, submittedDaysAgo: number, status: ApplicationSummary["status"] = "pending") {
  return {
    id,
    status,
    submittedAt: daysAgo(submittedDaysAgo),
    reviewedAt: null,
    volunteerId: `v-${id}`,
    isOwn: false,
    applicant: { first_name: first, last_name: "Doe", email: `${first.toLowerCase()}@example.com` },
  } satisfies ApplicationSummary
}

const applications = [
  application("a1", "Nora", 9),
  application("a2", "Ethan", 1),
  application("a3", "Maya", 0),
  application("a4", "Liam", 30, "approved"),
]

describe("ApplicantsList", () => {
  it("lists every applicant with how long ago they applied, marking the open one", () => {
    render(<ApplicantsList applications={applications} currentId="a2" now={NOW} />)
    const list = screen.getByRole("region", { name: "Applicants" })
    expect(within(list).getByText("4 total")).toBeInTheDocument()

    const links = within(list).getAllByRole("link")
    expect(links.map((link) => link.textContent)).toEqual([
      "Nora Doeapplied 9 days ago, waiting too long",
      "Ethan Doeapplied 1 day ago",
      "Maya Doeapplied Today",
      "Liam Doeapplied 30 days ago",
    ])
    expect(links[1]).toHaveAttribute("aria-current", "page")
    expect(links[1]).toHaveAttribute("href", "/admin/applications/a2")
    expect(links[0]).not.toHaveAttribute("aria-current")
  })

  it("pages through a long list, starting on the page with the open applicant", async () => {
    const user = userEvent.setup()
    const many = Array.from({ length: 5 }, (_, i) => application(`a${i}`, `Person${i}`, i))
    render(<ApplicantsList applications={many} currentId="a3" now={NOW} pageSize={2} />)

    const names = () => screen.getAllByRole("link", { name: /Person/ }).map((link) => link.textContent?.split("applied")[0])
    expect(names()).toEqual(["Person2 Doe", "Person3 Doe"])

    await user.click(screen.getByRole("button", { name: /Next/ }))
    expect(names()).toEqual(["Person4 Doe"])
  })

  it("says so when there are no applications", () => {
    render(<ApplicantsList applications={[]} currentId="a1" now={NOW} />)
    expect(screen.getByText("No applications yet.")).toBeInTheDocument()
  })
})
