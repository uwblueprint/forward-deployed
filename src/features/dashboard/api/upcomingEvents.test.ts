import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockGetUserRole, mockEventsPage, mockEventsCount, calls } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockGetUserRole: vi.fn(),
  mockEventsPage: vi.fn(),
  mockEventsCount: vi.fn(),
  calls: [] as [string, unknown[]][],
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => {
      if (table !== "events") throw new Error(`unexpected table: ${table}`)
      return {
        select: (columns: string, opts?: { count?: string; head?: boolean }) => {
          calls.push(["select", [columns, opts]])
          const head = opts?.head === true
          return {
            eq: (...eqArgs: unknown[]) => {
              calls.push(["eq", eqArgs])
              return {
                gt: (...gtArgs: unknown[]) => {
                  calls.push(["gt", gtArgs])
                  if (head) return mockEventsCount()
                  return {
                    order: (...orderArgs: unknown[]) => {
                      calls.push(["order", orderArgs])
                      return {
                        range: (...rangeArgs: unknown[]) => {
                          calls.push(["range", rangeArgs])
                          return mockEventsPage()
                        },
                      }
                    },
                  }
                },
              }
            },
          }
        },
      }
    },
  })),
}))

vi.mock("@/lib/user-role", () => ({ getUserRole: mockGetUserRole }))

import { DASHBOARD_UPCOMING_EVENTS_PAGE_SIZE, getDashboardUpcomingEvents } from "./upcomingEvents"

function eventRow() {
  return {
    id: "e1",
    title: "Riverfront Cleanup",
    starts_at: "2026-02-01T00:00:00.000Z",
    ends_at: "2026-02-01T02:00:00.000Z",
    location: "Eastside Community Hub",
    capacity: 10,
    registration_count: 3,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockGetUserRole.mockResolvedValue("admin")
  mockEventsPage.mockResolvedValue({ data: [], error: null, count: 0 })
  mockEventsCount.mockResolvedValue({ count: 0, error: null })
})

describe("getDashboardUpcomingEvents", () => {
  it("rejects signed-out callers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })
    expect(mockEventsPage).not.toHaveBeenCalled()
  })

  it.each([["volunteer"], [null]])("forbids a %s caller", async (role) => {
    mockGetUserRole.mockResolvedValue(role)
    await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toEqual({
      ok: false,
      error: { type: "forbidden" },
    })
    expect(mockEventsPage).not.toHaveBeenCalled()
  })

  it("allows an admin caller", async () => {
    await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toMatchObject({ ok: true })
  })

  it("allows a manager caller", async () => {
    mockGetUserRole.mockResolvedValue("manager")
    await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toMatchObject({ ok: true })
  })

  it("returns an empty page with default pagination fields when there is no data", async () => {
    await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toEqual({
      ok: true,
      data: { events: [], page: 1, pageSize: DASHBOARD_UPCOMING_EVENTS_PAGE_SIZE, totalCount: 0 },
    })
  })

  it("returns the rows as-is and the reported total count", async () => {
    const rows = [eventRow()]
    mockEventsPage.mockResolvedValue({ data: rows, error: null, count: 1 })
    await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toMatchObject({
      ok: true,
      data: { events: rows, totalCount: 1 },
    })
  })

  it("filters by published status and a future start, ordered by starts_at", async () => {
    await getDashboardUpcomingEvents({ page: 1 })
    expect(calls.find(([op, args]) => op === "eq" && args[0] === "status")).toEqual(["eq", ["status", "published"]])
    const gtCall = calls.find(([op]) => op === "gt")
    expect(gtCall?.[1][0]).toBe("starts_at")
    expect(calls.find(([op]) => op === "order")).toEqual(["order", ["starts_at"]])
  })

  describe("pagination", () => {
    it("ranges the first page from 0 using the default page size", async () => {
      await getDashboardUpcomingEvents({ page: 1 })
      expect(calls.find(([op]) => op === "range")).toEqual(["range", [0, DASHBOARD_UPCOMING_EVENTS_PAGE_SIZE - 1]])
    })

    it("ranges a later page using a custom page size", async () => {
      await getDashboardUpcomingEvents({ page: 3, pageSize: 5 })
      expect(calls.find(([op]) => op === "range")).toEqual(["range", [10, 14]])
    })

    it("reports the requested page and page size back on the result", async () => {
      await expect(getDashboardUpcomingEvents({ page: 2, pageSize: 5 })).resolves.toMatchObject({
        ok: true,
        data: { page: 2, pageSize: 5 },
      })
    })
  })

  describe("org isolation", () => {
    it("never adds an explicit organization_id filter, relying on RLS", async () => {
      await getDashboardUpcomingEvents({ page: 1 })
      expect(calls.find(([op, args]) => op === "eq" && args[0] === "organization_id")).toBeUndefined()
    })
  })

  describe("a page past the last page (PGRST103)", () => {
    it("falls back to a head-only count with the same filters and returns an empty page", async () => {
      mockEventsPage.mockResolvedValue({
        data: null,
        error: { code: "PGRST103", message: "Requested range not satisfiable" },
      })
      mockEventsCount.mockResolvedValue({ count: 7, error: null })

      await expect(getDashboardUpcomingEvents({ page: 99, pageSize: 5 })).resolves.toEqual({
        ok: true,
        data: { events: [], page: 99, pageSize: 5, totalCount: 7 },
      })

      // The fallback count query applies the same status/starts_at filters as the page query.
      const eqCalls = calls.filter(([op]) => op === "eq")
      const gtCalls = calls.filter(([op]) => op === "gt")
      expect(eqCalls).toEqual([
        ["eq", ["status", "published"]],
        ["eq", ["status", "published"]],
      ])
      expect(gtCalls[0][1][0]).toBe("starts_at")
      expect(gtCalls[1][1][0]).toBe("starts_at")
    })

    it("surfaces a backend error when the fallback count query itself fails", async () => {
      mockEventsPage.mockResolvedValue({
        data: null,
        error: { code: "PGRST103", message: "Requested range not satisfiable" },
      })
      mockEventsCount.mockResolvedValue({ count: null, error: { message: "count down" } })

      await expect(getDashboardUpcomingEvents({ page: 99 })).resolves.toEqual({
        ok: false,
        error: { type: "backend", message: "Something went wrong. Please try again." },
      })
    })
  })

  describe("a failing page query that isn't PGRST103", () => {
    it("is reported as a backend error, and the fallback count is never run", async () => {
      mockEventsPage.mockResolvedValue({ data: null, error: { code: "500", message: "events down" } })
      await expect(getDashboardUpcomingEvents({ page: 1 })).resolves.toEqual({
        ok: false,
        error: { type: "backend", message: "Something went wrong. Please try again." },
      })
      expect(mockEventsCount).not.toHaveBeenCalled()
    })
  })
})
