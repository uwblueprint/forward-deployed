import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({
  params: new URLSearchParams(),
  push: vi.fn(),
  refresh: vi.fn(),
}))
const { mockDecideMany, mockDownload, mockAccepted, mockRejected } = vi.hoisted(() => ({
  mockDecideMany: vi.fn(),
  mockDownload: vi.fn(),
  mockAccepted: vi.fn(),
  mockRejected: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, refresh: nav.refresh }),
  usePathname: () => "/admin/applications",
  useSearchParams: () => nav.params,
}))
vi.mock("../api/actions", () => ({
  decideApplicationsAction: (...args: unknown[]) => mockDecideMany(...args),
}))
vi.mock("@/lib/download", () => ({
  downloadCsv: (name: string, text: string) => mockDownload(name, text),
}))
vi.mock("./decisionToasts", () => ({
  showAcceptedToast: (ids: string[]) => mockAccepted(ids),
  showRejectedToast: (count: number) => mockRejected(count),
}))

import type { ApplicationSummary } from "../api/applicationReview"
import { ApplicationQueue } from "./ApplicationQueue"

const NOW = Date.parse("2026-11-20T15:00:00.000Z")
const daysAgo = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString()

function application(
  id: string,
  status: ApplicationSummary["status"],
  submittedDaysAgo: number,
  name: [string, string],
  isOwn = false
): ApplicationSummary {
  return {
    id,
    status,
    submittedAt: daysAgo(submittedDaysAgo),
    reviewedAt: status === "pending" ? null : daysAgo(0),
    volunteerId: `v-${id}`,
    isOwn,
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
    .map((row) => within(row).getAllByRole("link")[0].textContent)
}

function cellUnder(header: string, name: string) {
  const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent)
  return within(rowFor(name)).getAllByRole("cell")[headers.indexOf(header)].textContent
}

beforeEach(() => {
  vi.resetAllMocks()
  nav.params = new URLSearchParams()
  window.history.replaceState(null, "", "/admin/applications")
})

describe("ApplicationQueue", () => {
  it("has the two Figma tabs, with the total on All", () => {
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["All 5", "Rejected"])
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "",
      "Name",
      "Email",
      "Status",
      "Date",
      "Open",
    ])
  })

  it("narrows the list to rejected applications and back", async () => {
    const user = userEvent.setup()
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(names()).toHaveLength(5)

    await user.click(screen.getByRole("tab", { name: /Rejected/ }))
    expect(names()).toEqual(["Zoe Nguyen"])
    expect(window.location.search).toBe("?status=rejected")

    await user.click(screen.getByRole("tab", { name: /All/ }))
    expect(names()).toHaveLength(5)
    expect(window.location.search).toBe("")
  })

  it("labels the statuses the way Figma does", () => {
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(cellUnder("Status", "Nora Ellis")).toBe("New")
    expect(cellUnder("Status", "Liam Brooks")).toBe("Approved")
    expect(cellUnder("Status", "Zoe Nguyen")).toBe("Rejected")
  })

  it("shows how long a new application has waited, and when a decided one was decided", () => {
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(cellUnder("Date", "Nora Ellis")).toBe("9 days")
    expect(cellUnder("Date", "Ethan Park")).toBe("7 days")
    expect(cellUnder("Date", "Maya Patel")).toBe("Today")
    expect(cellUnder("Date", "Liam Brooks")).toBe("Nov 20, 2026")
  })

  it("flags applications that have waited more than 7 days, and View narrows the list to new ones", async () => {
    const user = userEvent.setup()
    render(<ApplicationQueue applications={applications} now={NOW} />)
    // Nora (9 days). Ethan is at exactly 7, and Zoe's 12 days ended in a decision.
    expect(screen.getByRole("status")).toHaveTextContent("1 application has waited more than 7 days.")

    await user.click(within(screen.getByRole("status")).getByRole("button", { name: /View/ }))
    expect(names()).toEqual(["Nora Ellis", "Ethan Park", "Maya Patel"])
    expect(window.location.search).toBe("?status=pending")

    await user.click(screen.getByRole("button", { name: "Showing New applications only. Show all" }))
    expect(names()).toHaveLength(5)
  })

  it("lets the reviewer dismiss the overdue notice", async () => {
    const user = userEvent.setup()
    render(<ApplicationQueue applications={applications} now={NOW} />)
    await user.click(screen.getByRole("button", { name: "Dismiss this notice" }))
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("says nothing when no application is overdue", () => {
    render(<ApplicationQueue applications={applications.slice(1)} now={NOW} />)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })

  it("opens narrowed by ?status=", () => {
    nav.params = new URLSearchParams("status=pending")
    const { unmount } = render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(names()).toEqual(["Nora Ellis", "Ethan Park", "Maya Patel"])
    expect(screen.getByRole("button", { name: "Showing New applications only. Show all" })).toBeInTheDocument()
    unmount()

    nav.params = new URLSearchParams("status=rejected")
    render(<ApplicationQueue applications={applications} now={NOW} />)
    expect(screen.getByRole("tab", { name: /Rejected/ })).toHaveAttribute("aria-selected", "true")
    expect(names()).toEqual(["Zoe Nguyen"])
  })

  it("links each row to its application and falls back to the email with no name", async () => {
    const user = userEvent.setup()
    const unnamed = {
      ...application("a9", "pending", 1, ["", ""]),
      applicant: { first_name: null, last_name: null, email: "anon@example.com" },
    } as ApplicationSummary
    render(<ApplicationQueue applications={[applications[0], unnamed]} now={NOW} />)
    expect(screen.getByRole("link", { name: "Nora Ellis" })).toHaveAttribute("href", "/admin/applications/a1")
    expect(screen.getByRole("link", { name: "Open Nora Ellis's application" })).toHaveAttribute(
      "href",
      "/admin/applications/a1"
    )
    expect(screen.getByRole("link", { name: "anon@example.com" })).toHaveAttribute("href", "/admin/applications/a9")

    // Clicking anywhere else on the row opens it too.
    await user.click(within(rowFor("Nora Ellis")).getByText("nora@example.com"))
    expect(nav.push).toHaveBeenCalledWith("/admin/applications/a1")
  })

  it("won't let the reviewer tick their own application", () => {
    const own = application("a7", "pending", 2, ["Sam", "Self"], true)
    render(<ApplicationQueue applications={[applications[0], own]} now={NOW} />)
    expect(screen.getByRole("checkbox", { name: "Select Sam Self" })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("checkbox", { name: "Select Nora Ellis" })).not.toHaveAttribute("aria-disabled", "true")
  })

  it("accepts the ticked applications together", async () => {
    const user = userEvent.setup()
    mockDecideMany.mockResolvedValue({
      ok: true,
      data: {
        status: "approved",
        outcomes: [
          { applicationId: "a1", ok: true },
          { applicationId: "a2", ok: true },
        ],
      },
    })
    render(<ApplicationQueue applications={applications} now={NOW} />)

    await user.click(screen.getByRole("checkbox", { name: "Select Nora Ellis" }))
    await user.click(screen.getByRole("checkbox", { name: "Select Ethan Park" }))
    expect(screen.getByText("2 selected")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Accept" }))

    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByRole("heading", { name: "Accept volunteers" })).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Accept applications" }))

    await waitFor(() =>
      expect(mockDecideMany).toHaveBeenCalledWith(
        [
          { applicationId: "a1", expectedStatus: "pending" },
          { applicationId: "a2", expectedStatus: "pending" },
        ],
        "approved",
        undefined
      )
    )
    await waitFor(() => expect(mockAccepted).toHaveBeenCalledWith(["v-a1", "v-a2"]))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("lists the applications it couldn't reject, and why", async () => {
    const user = userEvent.setup()
    mockDecideMany.mockResolvedValue({
      ok: true,
      data: {
        status: "rejected",
        outcomes: [
          { applicationId: "a1", ok: true },
          { applicationId: "a2", ok: false, error: { type: "already-decided" } },
        ],
      },
    })
    render(<ApplicationQueue applications={applications} now={NOW} />)

    await user.click(screen.getByRole("checkbox", { name: "Select Nora Ellis" }))
    await user.click(screen.getByRole("checkbox", { name: "Select Ethan Park" }))
    await user.click(screen.getByRole("button", { name: "Reject" }))
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject 2 volunteers" }))

    const dialog = await screen.findByRole("dialog")
    expect(await within(dialog).findByText("Couldn't reject 1 of 2")).toBeInTheDocument()
    expect(within(dialog).getByText(/^Ethan Park:/)).toBeInTheDocument()
    expect(mockRejected).toHaveBeenCalledWith(1)
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument()
  })

  it("exports the rows it shows, in the order shown", async () => {
    const user = userEvent.setup()
    nav.params = new URLSearchParams("status=rejected")
    render(<ApplicationQueue applications={applications} now={NOW} />)

    await user.click(screen.getByRole("button", { name: "Export" }))
    expect(mockDownload).toHaveBeenCalledTimes(1)
    const [fileName, text] = mockDownload.mock.calls[0] as [string, string]
    expect(fileName).toBe("volunteer-applications.csv")
    const lines = text.trim().split("\r\n")
    expect(lines[0]).toContain("Name,Email,Status,Submitted,Decided,Days waiting")
    expect(lines.slice(1)).toEqual([expect.stringContaining("Zoe Nguyen,zoe@example.com,Rejected")])
  })
})
