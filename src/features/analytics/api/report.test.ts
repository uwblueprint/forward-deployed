import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { completedEventsCsv } from "../utils/csv"
import { getAnalyticsReport } from "./report"

const event = (id: string, extra: object = {}) => ({
  id,
  title: `Event ${id}`,
  starts_at: "2026-10-01T14:00:00Z",
  ends_at: "2026-10-01T16:30:00Z",
  location: "12 King St",
  capacity: 15,
  registration_count: 12,
  ...extra,
})

const signup = (event_id: string, hours: number | null) => ({ event_id, hours, attendance_status: "attended" })

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  mockGetUser.mockResolvedValue({ data: { user: { id: "staff-1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe("getAnalyticsReport", () => {
  it("refuses a signed-out caller and a volunteer without reading anything", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } })
    expect(await getAnalyticsReport()).toEqual({ ok: false, error: { type: "unauthenticated" } })

    mockGetUserRole.mockResolvedValue("volunteer")
    expect(await getAnalyticsReport()).toEqual({ ok: false, error: { type: "forbidden" } })
    expect(db.queries).toHaveLength(0)
  })

  it("lists completed events and totals the hours credited to attended signups", async () => {
    db.respond("events.select", { data: [event("a"), event("b", { capacity: null, registration_count: null })], error: null })
    db.respond("volunteers.select", { data: null, count: 7, error: null })
    db.respond("registrations.select", {
      data: [
        // Staff credited 1.5 hours; the other signup has none set, so it earns the event's 2.5.
        signup("a", 1.5),
        signup("a", null),
        // "z" was attended but isn't a completed event, so it is outside this report.
        signup("z", 4),
      ],
      error: null,
    })

    const result = await getAnalyticsReport()

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.registeredVolunteers).toBe(7)
    expect(result.data.volunteerHours).toBe(4)
    expect(
      result.data.completedEvents.map(({ id, registered, attended, volunteerHours }) => ({ id, registered, attended, volunteerHours }))
    ).toEqual([
      { id: "a", registered: 12, attended: 2, volunteerHours: 4 },
      { id: "b", registered: 0, attended: 0, volunteerHours: 0 },
    ])
    expect(argsOf(db.find("events.select")[0], "eq")).toEqual(["status", "completed"])
    expect(argsOf(db.find("registrations.select")[0], "select")).toEqual(["event_id, hours, attendance_status"])
  })

  it("keeps reading past the API's 1000-row page", async () => {
    db.respond("events.select", { data: [event("a")], error: null })
    db.respond("volunteers.select", { data: null, count: 0, error: null })
    db.respond("registrations.select", { data: Array.from({ length: 1000 }, () => signup("a", null)), error: null })
    db.respond("registrations.select", { data: [signup("a", null)], error: null })

    const result = await getAnalyticsReport()

    expect(result.ok && result.data.completedEvents[0].attended).toBe(1001)
    expect(db.find("registrations.select").map((query) => argsOf(query, "range"))).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it("hides the database's own message when a read fails", async () => {
    db.respond("events.select", { data: null, error: { code: "XX000", message: "relation secret does not exist" } })
    db.respond("volunteers.select", { data: null, count: 0, error: null })
    db.respond("registrations.select", { data: [], error: null })

    expect(await getAnalyticsReport()).toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})

describe("completedEventsCsv", () => {
  it("quotes commas and quotes, and stops a title from running as a formula", () => {
    const csv = completedEventsCsv([
      {
        ...event("a"),
        title: '=HYPERLINK("http://x","hi")',
        location: "12 King St, Waterloo",
        registered: 12,
        attended: 2,
        volunteerHours: 4,
      },
      { ...event("b"), title: "Park cleanup", location: null, capacity: null, registered: 3, attended: 0, volunteerHours: 0 },
    ])

    expect(csv.split("\r\n")).toEqual([
      "\uFEFFEvent,Date,Location,Status,Registered,Capacity,Attended,Volunteer hours",
      `"'=HYPERLINK(""http://x"",""hi"")",2026-10-01,"12 King St, Waterloo",Completed,12,15,2,4`,
      "Park cleanup,2026-10-01,,Completed,3,,0,0",
      "",
    ])
  })
})
