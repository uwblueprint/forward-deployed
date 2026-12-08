import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

import { NOW, testEvent } from "../components/testEvent"

const mockGetUser = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))

import { getVolunteerHome } from "./volunteerHome"

const ok = (data: unknown) => ({ data, error: null })
const failure = { data: null, error: { code: "XX000", message: "relation secret does not exist" } }

const open = testEvent({ id: "open", title: "Open event" })
const joined = testEvent({ id: "joined", title: "Joined event", starts_at: "2026-12-01T15:00:00Z", ends_at: "2026-12-01T18:00:00Z" })
const underWay = testEvent({ id: "under-way", starts_at: "2026-11-19T11:00:00Z", ends_at: "2026-11-19T13:00:00Z" })
const attended = testEvent({ id: "attended", status: "completed", starts_at: "2026-10-01T14:00:00Z", ends_at: "2026-10-01T16:30:00Z" })
const noShow = testEvent({ id: "no-show", status: "completed", starts_at: "2026-10-02T14:00:00Z", ends_at: "2026-10-02T16:00:00Z" })
const dropped = testEvent({ id: "dropped", title: "Dropped event" })
const full = testEvent({ id: "full", capacity: 5, registration_count: 5 })
const cancelledEvent = testEvent({ id: "cancelled-event", status: "cancelled" })

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
})

describe("getVolunteerHome", () => {
  it("is unauthenticated without a session, and reads nothing", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    expect(await getVolunteerHome(NOW)).toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(db.queries).toHaveLength(0)
  })

  it("sorts each event into upcoming, discover, or neither, and totals attended hours", async () => {
    db.respond("volunteers.select", ok({ id: "v1", status: "approved", location: " Waterloo " }))
    db.respond("events.select", ok([attended, noShow, underWay, joined, open, dropped, full, cancelledEvent]))
    db.respond(
      "registrations.select",
      ok([
        { event_id: "attended", status: "registered", attendance_status: "attended" },
        { event_id: "no-show", status: "registered", attendance_status: "no_show" },
        { event_id: "under-way", status: "registered", attendance_status: null },
        { event_id: "joined", status: "registered", attendance_status: null },
        { event_id: "dropped", status: "cancelled", attendance_status: null },
        { event_id: "cancelled-event", status: "registered", attendance_status: null },
      ])
    )

    const result = await getVolunteerHome(NOW)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.volunteerStatus).toBe("approved")
    expect(result.data.location).toBe("Waterloo")
    // Still signed up and not over; the organizer's cancellation takes an event off the list.
    expect(result.data.upcoming.map((event) => event.id)).toEqual(["under-way", "joined"])
    // Joinable and not already signed up; a signup the volunteer cancelled can be taken up again.
    expect(result.data.discover.map((event) => event.id)).toEqual(["open", "dropped"])
    expect(result.data.hours).toBe(2.5)
    expect(result.data.eventsCompleted).toBe(1)
    expect(argsOf(db.find("registrations.select")[0], "eq")).toEqual(["volunteer_id", "v1"])
    expect(argsOf(db.find("volunteers.select")[0], "eq")).toEqual(["user_id", "user-1"])
  })

  it("lets someone with no profile browse, with nothing of their own", async () => {
    db.respond("volunteers.select", ok(null))
    db.respond("events.select", ok([open]))

    expect(await getVolunteerHome(NOW)).toEqual({
      ok: true,
      data: { volunteerStatus: null, location: null, upcoming: [], discover: [open], hours: 0, eventsCompleted: 0 },
    })
    expect(db.find("registrations.select")).toHaveLength(0)
  })

  it("hides the database's own message when a read fails", async () => {
    db.respond("volunteers.select", ok({ id: "v1", status: "approved", location: null }))
    db.respond("events.select", failure)

    expect(await getVolunteerHome(NOW)).toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })

    db.reset()
    db.respond("volunteers.select", ok({ id: "v1", status: "approved", location: null }))
    db.respond("events.select", ok([]))
    db.respond("registrations.select", failure)

    expect(await getVolunteerHome(NOW)).toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
