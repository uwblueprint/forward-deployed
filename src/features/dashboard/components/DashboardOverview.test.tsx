import { render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { mockRequireRole, mockGetDashboardCounts, mockGetDashboardUpcomingEvents, mockRefresh } = vi.hoisted(() => ({
  mockRequireRole: vi.fn(),
  mockGetDashboardCounts: vi.fn(),
  mockGetDashboardUpcomingEvents: vi.fn(),
  mockRefresh: vi.fn(),
}))

vi.mock("@/features/auth", () => ({ requireRole: mockRequireRole }))
vi.mock("../api/dashboardCounts", () => ({ getDashboardCounts: mockGetDashboardCounts }))
vi.mock("../api/upcomingEvents", () => ({ getDashboardUpcomingEvents: mockGetDashboardUpcomingEvents }))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
  redirect: (path: string) => {
    throw new Error(`REDIRECT ${path}`)
  },
}))

import { DashboardOverview } from "./DashboardOverview"

const USER = { email: "famay@example.org", user_metadata: { full_name: "Famay Wuong" } }

function params(page?: string) {
  return Promise.resolve(page === undefined ? {} : { page })
}

function counts(overrides: Partial<{ totalVolunteers: number; pendingApplications: number; upcomingEvents: number; totalEvents: number; nearFullEvents: number }> = {}) {
  return {
    ok: true as const,
    data: { totalVolunteers: 12, pendingApplications: 0, upcomingEvents: 3, totalEvents: 5, nearFullEvents: 0, ...overrides },
  }
}

function upcoming(overrides: Partial<{ events: unknown[]; page: number; pageSize: number; totalCount: number }> = {}) {
  return {
    ok: true as const,
    data: { events: [], page: 1, pageSize: 5, totalCount: 0, ...overrides },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-01-15T16:00:00.000Z")) // 11:00 EST -> "Good Morning"
  mockRequireRole.mockResolvedValue(USER)
  mockGetDashboardCounts.mockResolvedValue(counts())
  mockGetDashboardUpcomingEvents.mockResolvedValue(upcoming())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("DashboardOverview", () => {
  it("gates on admin/manager before fetching anything", async () => {
    await DashboardOverview({ searchParams: params() })
    expect(mockRequireRole).toHaveBeenCalledWith(["admin", "manager"])
  })

  it("does not swallow a gating failure (requireRole's own notFound())", async () => {
    mockRequireRole.mockRejectedValue(new Error("NEXT_NOT_FOUND"))
    await expect(DashboardOverview({ searchParams: params() })).rejects.toThrow("NEXT_NOT_FOUND")
    expect(mockGetDashboardCounts).not.toHaveBeenCalled()
  })

  it("renders the greeting with the signed-in user's first name", async () => {
    render(await DashboardOverview({ searchParams: params() }))
    expect(screen.getByText("Good Morning, Famay")).toBeInTheDocument()
  })

  it("greets without a name instead of falling back to the email", async () => {
    mockRequireRole.mockResolvedValue({ email: "jsmith42@example.org", user_metadata: {} })
    render(await DashboardOverview({ searchParams: params() }))
    expect(screen.getByRole("heading", { level: 1, name: "Good Morning" })).toBeInTheDocument()
  })

  it.each(["1e30", "2.5", "-3", "abc", "0"])("treats ?page=%s as page 1", async (page) => {
    render(await DashboardOverview({ searchParams: params(page) }))
    expect(mockGetDashboardUpcomingEvents).toHaveBeenCalledWith({ page: 1 })
  })

  it("renders the KPI cards from the counts, linking to their pages", async () => {
    render(await DashboardOverview({ searchParams: params() }))
    expect(screen.getByRole("link", { name: /Upcoming Events/ })).toHaveAttribute("href", "/admin/events")
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Volunteers/ })).toHaveAttribute("href", "/admin/volunteers")
    expect(screen.getByText("12")).toBeInTheDocument()
  })

  it("shows the Awaiting Review badge when there are pending applications", async () => {
    mockGetDashboardCounts.mockResolvedValue(counts({ pendingApplications: 2 }))
    render(await DashboardOverview({ searchParams: params() }))
    expect(screen.getByRole("link", { name: "2 Awaiting Review" })).toHaveAttribute("href", "/admin/applications")
  })

  it("hides the Awaiting Review badge when there are no pending applications", async () => {
    render(await DashboardOverview({ searchParams: params() }))
    expect(screen.queryByRole("link", { name: /Awaiting Review/ })).toBeNull()
  })

  it("renders the Upcoming Events section", async () => {
    render(await DashboardOverview({ searchParams: params() }))
    expect(screen.getByRole("heading", { name: "Upcoming Events" })).toBeInTheDocument()
  })

  describe("first-use empty state", () => {
    it("renders with a Create Event button when there are no volunteers, events or pending applications", async () => {
      mockGetDashboardCounts.mockResolvedValue(
        counts({ totalVolunteers: 0, upcomingEvents: 0, totalEvents: 0, pendingApplications: 0 })
      )
      render(await DashboardOverview({ searchParams: params() }))
      expect(screen.getByText("Set up your dashboard")).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Create Event" })).toHaveAttribute("href", "/admin/events/new")
      expect(screen.queryByRole("heading", { name: "Upcoming Events" })).toBeNull()
    })

    it("does not render for an organization whose events are all past or drafts", async () => {
      mockGetDashboardCounts.mockResolvedValue(
        counts({ totalVolunteers: 0, upcomingEvents: 0, totalEvents: 4, pendingApplications: 0 })
      )
      render(await DashboardOverview({ searchParams: params() }))
      expect(screen.queryByText("Set up your dashboard")).toBeNull()
    })

    it("does not render when there are pending applications, even with zero volunteers and events", async () => {
      mockGetDashboardCounts.mockResolvedValue(
        counts({ totalVolunteers: 0, upcomingEvents: 0, pendingApplications: 2 })
      )
      render(await DashboardOverview({ searchParams: params() }))
      expect(screen.queryByText("Set up your dashboard")).toBeNull()
      expect(screen.getByRole("link", { name: "2 Awaiting Review" })).toBeInTheDocument()
    })
  })

  describe("error state", () => {
    it("renders and logs when the counts query fails", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
      mockGetDashboardCounts.mockResolvedValue({ ok: false, error: { type: "backend", message: "counts down" } })
      render(await DashboardOverview({ searchParams: params() }))
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the dashboard")
      expect(consoleError).toHaveBeenCalledWith("Failed to load dashboard counts", { type: "backend", message: "counts down" })
    })

    it("renders and logs when the upcoming events query fails", async () => {
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
      mockGetDashboardUpcomingEvents.mockResolvedValue({ ok: false, error: { type: "backend", message: "events down" } })
      render(await DashboardOverview({ searchParams: params() }))
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load the dashboard")
      expect(consoleError).toHaveBeenCalledWith("Failed to load dashboard upcoming events", {
        type: "backend",
        message: "events down",
      })
    })
  })

  describe("a page past the last one", () => {
    it("goes to the last page that has events", async () => {
      mockGetDashboardUpcomingEvents.mockResolvedValue(upcoming({ page: 9, totalCount: 12 }))
      await expect(DashboardOverview({ searchParams: params("9") })).rejects.toThrow("REDIRECT /admin/dashboard?page=3")
    })

    it("goes to the plain dashboard when there is only one page", async () => {
      mockGetDashboardUpcomingEvents.mockResolvedValue(upcoming({ page: 2, totalCount: 3 }))
      await expect(DashboardOverview({ searchParams: params("2") })).rejects.toThrow("REDIRECT /admin/dashboard")
    })

    it("keeps a page that exists", async () => {
      mockGetDashboardUpcomingEvents.mockResolvedValue(upcoming({ page: 2, totalCount: 12 }))
      await DashboardOverview({ searchParams: params("2") })
      expect(mockGetDashboardUpcomingEvents).toHaveBeenCalledWith({ page: 2 })
    })
  })

  describe("page search param", () => {
    it.each([
      ["1", undefined, 1],
      ["non-integer falls back to 1", "abc", 1],
      ["zero falls back to 1", "0", 1],
      ["negative falls back to 1", "-3", 1],
      ["a decimal falls back to 1", "2.5", 1],
    ])("%s", async (_label, raw, expected) => {
      await DashboardOverview({ searchParams: params(raw) })
      expect(mockGetDashboardUpcomingEvents).toHaveBeenCalledWith({ page: expected })
    })
  })
})
