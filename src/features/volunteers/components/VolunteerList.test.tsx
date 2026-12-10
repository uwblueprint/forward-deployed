import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { VolunteerWithUser } from "@/lib/adapters"
import { MOCK_VOLUNTEERS } from "@/lib/adapters/mock"

import type { VolunteerDetails } from "../api/volunteerDetails"

const nav = vi.hoisted(() => ({ params: new URLSearchParams() }))
const { mockDetails, mockDownload } = vi.hoisted(() => ({ mockDetails: vi.fn(), mockDownload: vi.fn() }))

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/volunteers",
  useSearchParams: () => nav.params,
}))
vi.mock("../api/actions", () => ({
  getVolunteerDetailsAction: (id: string) => mockDetails(id),
  addVolunteerApplicationNoteAction: vi.fn(),
  deleteVolunteerApplicationNoteAction: vi.fn(),
}))
vi.mock("@/lib/download", () => ({
  downloadCsv: (name: string, text: string) => mockDownload(name, text),
}))

import { VolunteerList } from "./VolunteerList"

function volunteer(fields: Partial<VolunteerWithUser>): VolunteerWithUser {
  return { ...MOCK_VOLUNTEERS[0], user: null, availability: [], ...fields }
}

const volunteers: VolunteerWithUser[] = [
  volunteer({
    id: "v1",
    status: "approved",
    location: "Kitchener, ON",
    phone: "555-0100",
    availability: [
      { weekday: "wednesday", shift: "morning" },
      { weekday: "monday", shift: "afternoon" },
    ],
    skills: ["Driving", "First aid"],
    created_at: "2026-10-01T12:00:00.000Z",
    user: { first_name: "Zara", last_name: "Ali", email: "zara@example.com" },
  }),
  volunteer({
    id: "v2",
    status: "pending",
    location: null,
    availability: [],
    skills: [],
    user: { first_name: "Maya", last_name: "Chen", email: "maya@example.com" },
  }),
  volunteer({ id: "v3", user: null, location: null, skills: [], availability: [] }),
]

function details(v: VolunteerWithUser): VolunteerDetails {
  return {
    volunteer: v,
    user: v.user && { id: `u-${v.id}`, ...v.user },
    latestApplication: {
      id: `a-${v.id}`,
      status: "approved",
      applicantMessage: null,
      submittedAt: "2026-10-02T12:00:00Z",
      reviewedAt: "2026-10-03T12:00:00Z",
      hasResume: true,
      resumeFile: { name: "zara-cv.pdf", size: 2.4 * 1024 * 1024 },
      answers: [{ questionId: "q1", question: "Why us?", fieldType: "textarea", answer: "To help" }],
    },
    events: [],
    eventsAttended: 0,
    hours: 6.5,
    lastActive: "2026-10-20T14:00:00Z",
    signedWaivers: [],
    canManageNotes: false,
    notes: [],
    skillOptions: [],
  }
}

const LAST_ACTIVE = { v1: "2026-10-20T14:00:00Z", v2: null }

function bodyRows() {
  return screen.getAllByRole("row").slice(1)
}

function cellUnder(header: string, row: HTMLElement) {
  const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent)
  return within(row).getAllByRole("cell")[headers.indexOf(header)].textContent
}

const names = () => bodyRows().map((row) => cellUnder("Name", row))
const rowFor = (name: string) => bodyRows().find((row) => cellUnder("Name", row) === name)!

beforeEach(() => {
  vi.resetAllMocks()
  nav.params = new URLSearchParams()
  window.history.replaceState(null, "", "/admin/volunteers")
  mockDetails.mockImplementation(async (id: string) => ({ ok: true, data: details(volunteers.find((v) => v.id === id)!) }))
})

describe("VolunteerList", () => {
  it("shows the Figma directory columns, in name order with unnamed volunteers last", () => {
    render(<VolunteerList volunteers={volunteers} lastActive={LAST_ACTIVE} />)
    expect(screen.getByRole("heading", { level: 1, name: "Volunteer Directory" })).toBeInTheDocument()
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "",
      "Name",
      "Email",
      "Status",
      "Last Active",
      "Open",
    ])
    // Only Email has a sort arrow in Figma.
    expect(screen.queryByRole("button", { name: /Last Active/ })).not.toBeInTheDocument()
    expect(names()).toEqual(["Maya Chen", "Zara Ali", "Unnamed volunteer"])
  })

  it("formats each field", () => {
    render(<VolunteerList volunteers={volunteers} lastActive={LAST_ACTIVE} />)
    const zara = rowFor("Zara Ali")
    expect(cellUnder("Email", zara)).toBe("zara@example.com")
    expect(cellUnder("Status", zara)).toBe("Active")
    expect(cellUnder("Last Active", zara)).toBe("Oct 20, 2026")
    expect(cellUnder("Status", rowFor("Maya Chen"))).toBe("Pending")
    // Never attended an event.
    expect(cellUnder("Last Active", rowFor("Maya Chen"))).toBe("Never")
    expect(cellUnder("Last Active", rowFor("Unnamed volunteer"))).toBe("Never")
  })

  it("shows a dash for Last Active when the dates couldn't be loaded", () => {
    render(<VolunteerList volunteers={volunteers} />)
    expect(cellUnder("Last Active", rowFor("Zara Ali"))).toBe("—")
  })

  it("still finds volunteers by the location, skills and availability it doesn't show", async () => {
    const user = userEvent.setup()
    render(<VolunteerList volunteers={volunteers} />)
    const search = screen.getByRole("searchbox", { name: "Search volunteers..." })

    for (const term of ["first aid", "wed", "kitchener"]) {
      await user.clear(search)
      await user.type(search, term)
      expect(names()).toEqual(["Zara Ali"])
    }
  })

  it("opens a volunteer's profile in a flyout from the row, and closes it", async () => {
    const user = userEvent.setup()
    render(<VolunteerList volunteers={volunteers} />)

    await user.click(within(rowFor("Zara Ali")).getByText("zara@example.com"))
    const flyout = await screen.findByRole("dialog")
    expect(within(flyout).getByRole("heading", { name: "Zara Ali" })).toBeInTheDocument()
    expect(window.location.search).toBe("?volunteer=v1")
    expect(within(flyout).getByRole("link", { name: "Open the full profile page" })).toHaveAttribute(
      "href",
      "/admin/volunteers/v1"
    )

    // The rest loads behind the row's details.
    expect(mockDetails).toHaveBeenCalledWith("v1")
    expect(await within(flyout).findByRole("link", { name: "zara-cv.pdf, PDF · 2.4 MB (opens in a new tab)" })).toHaveAttribute(
      "href",
      "/admin/applications/a-v1/resume"
    )
    expect(within(flyout).getByText("Last Active").nextElementSibling).toHaveTextContent("Oct 20, 2026")
    expect(within(flyout).getByText("Total hours").nextElementSibling).toHaveTextContent("6.5 hours")
    await user.click(within(flyout).getByRole("tab", { name: "Application" }))
    expect(within(flyout).getByText("To help")).toBeInTheDocument()

    await user.click(within(flyout).getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(window.location.search).toBe("")
  })

  it("opens the flyout from each row's open button", async () => {
    const user = userEvent.setup()
    render(<VolunteerList volunteers={volunteers} />)
    await user.click(screen.getByRole("button", { name: "Open Unnamed volunteer's profile" }))
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
    expect(window.location.search).toBe("?volunteer=v3")
  })

  it("closes on Back even before the router has caught up with opening", async () => {
    const user = userEvent.setup()
    render(<VolunteerList volunteers={volunteers} />)
    await user.click(screen.getByRole("button", { name: "Open Zara Ali's profile" }))
    expect(await screen.findByRole("dialog")).toBeInTheDocument()

    // The search params stay as they were (the router hasn't rendered the
    // push yet); only the address and a popstate say it went back.
    window.history.replaceState(null, "", "/admin/volunteers")
    window.dispatchEvent(new PopStateEvent("popstate"))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("opens with a profile showing when the link names one", async () => {
    nav.params = new URLSearchParams("volunteer=v2")
    render(<VolunteerList volunteers={volunteers} />)
    const flyout = await screen.findByRole("dialog")
    expect(within(flyout).getByRole("heading", { name: "Maya Chen" })).toBeInTheDocument()
  })

  it("says so when the profile can't be loaded", async () => {
    mockDetails.mockResolvedValue({ ok: false, error: { type: "backend", message: "x" } })
    nav.params = new URLSearchParams("volunteer=gone")
    render(<VolunteerList volunteers={volunteers} />)
    const flyout = await screen.findByRole("dialog")
    expect(await within(flyout).findByText("Couldn't load this volunteer")).toBeInTheDocument()
  })

  it("exports the volunteers it shows, or just the ticked ones", async () => {
    const user = userEvent.setup()
    render(<VolunteerList volunteers={volunteers} lastActive={LAST_ACTIVE} />)

    await user.type(screen.getByRole("searchbox", { name: "Search volunteers..." }), "a")
    await user.click(screen.getByRole("button", { name: "Export" }))
    const [fileName, text] = mockDownload.mock.calls[0] as [string, string]
    expect(fileName).toBe("volunteers.csv")
    const lines = text.trim().split("\r\n")
    expect(lines[0]).toContain("Name,Email,Phone,Location,Status,Skills,Availability,Signed up,Last active")
    expect(lines[1]).toMatch(/^Maya Chen,.*,Never$/)
    expect(lines[2]).toBe(
      'Zara Ali,zara@example.com,555-0100,"Kitchener, ON",Active,"Driving, First aid","Mon PM, Wed AM","Oct 01, 2026","Oct 20, 2026"'
    )

    await user.click(screen.getByRole("checkbox", { name: "Select Maya Chen" }))
    const bulk = screen.getAllByRole("button", { name: "Export" })
    await user.click(bulk[bulk.length - 1])
    const [, selected] = mockDownload.mock.calls[1] as [string, string]
    expect(selected.trim().split("\r\n")).toHaveLength(2)
    expect(selected).toContain("Maya Chen")
  })

  it("offers Add volunteer only to someone who can invite", () => {
    const { rerender } = render(<VolunteerList volunteers={volunteers} />)
    expect(screen.queryByRole("link", { name: "Add volunteer" })).not.toBeInTheDocument()

    rerender(<VolunteerList volunteers={volunteers} canInvite />)
    expect(screen.getByRole("link", { name: "Add volunteer" })).toHaveAttribute("href", "/admin/settings/team")
  })

  it("titles itself as a section under the CRM home", () => {
    render(<VolunteerList volunteers={volunteers} heading="section" />)
    expect(screen.getByRole("heading", { level: 2, name: "Volunteer Directory" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
  })

  it("shows the empty state with no volunteers", () => {
    render(<VolunteerList volunteers={[]} />)
    expect(screen.getByRole("cell", { name: "No records found" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled()
  })
})
