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

  it("splits the volunteer's own events from open ones, and totals attended hours", async () => {
    db.respond("volunteers.select", ok({ id: "v1", status: "approved" }))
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
    // First the volunteer's own events, then the open ones.
    db.respond("events.select", ok([attended, noShow, underWay, joined, cancelledEvent]))
    db.respond("events.select", ok([joined, open, dropped, full]))

    const result = await getVolunteerHome(NOW)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.volunteerStatus).toBe("approved")
    // Still signed up and not over; the organizer's cancellation takes an event off the list.
    expect(result.data.upcoming.map((event) => event.id)).toEqual(["under-way", "joined"])
    // Joinable and not already signed up; a signup the volunteer cancelled can be taken up again.
    expect(result.data.discover.map((event) => event.id)).toEqual(["open", "dropped"])
    expect(result.data.hours).toBe(2.5)
    expect(result.data.eventsAttended).toBe(1)

    const [mine, discover] = db.find("events.select")
    // Only signups still held are looked up; neither read is the whole events table.
    expect(argsOf(mine, "in")).toEqual(["id", ["attended", "no-show", "under-way", "joined", "cancelled-event"]])
    expect(argsOf(discover, "eq")).toEqual(["status", "published"])
    expect(argsOf(discover, "gt")).toEqual(["starts_at", new Date(NOW).toISOString()])
    expect(argsOf(discover, "limit")).toEqual([29])
    expect(argsOf(db.find("registrations.select")[0], "eq")).toEqual(["volunteer_id", "v1"])
    expect(argsOf(db.find("volunteers.select")[0], "eq")).toEqual(["user_id", "user-1"])
  })

  it("lets someone with no profile browse, with nothing of their own", async () => {
    db.respond("volunteers.select", ok(null))
    db.respond("events.select", ok([open]))

    expect(await getVolunteerHome(NOW)).toEqual({
      ok: true,
      data: {
        volunteerStatus: null,
        upcoming: [],
        pending: [],
        rejected: [],
        discover: [open],
        hours: 0,
        eventsAttended: 0,
        avatarPath: null,
        bio: null,
      },
    })
    expect(db.find("registrations.select")).toHaveLength(0)
    expect(db.find("events.select")).toHaveLength(1)
  })

  it("marks sign-ups waiting for staff or turned down, and credits the hours staff entered", async () => {
    db.respond("volunteers.select", ok({ id: "v1", status: "approved", avatar_path: "v1/photo.png", bio: "Hi there" }))
    db.respond(
      "registrations.select",
      ok([
        { event_id: "attended", status: "registered", attendance_status: "attended", hours: 4 },
        { event_id: "joined", status: "pending", attendance_status: null, hours: null },
        { event_id: "open", status: "rejected", attendance_status: null, hours: null },
      ])
    )
    db.respond("events.select", ok([attended, joined, open]))
    db.respond("events.select", ok([joined, open, full]))

    const result = await getVolunteerHome(NOW)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.upcoming.map((event) => event.id)).toEqual(["joined", "open"])
    expect(result.data.pending).toEqual(["joined"])
    expect(result.data.rejected).toEqual(["open"])
    // Asked for already, so not offered again.
    expect(result.data.discover).toEqual([])
    // The staff-entered hours, not the event's length.
    expect(result.data.hours).toBe(4)
    expect(result.data).toMatchObject({ avatarPath: "v1/photo.png", bio: "Hi there" })
  })

  it("hides the database's own message when a read fails", async () => {
    const hidden = { ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } }

    db.respond("volunteers.select", failure)
    expect(await getVolunteerHome(NOW)).toEqual(hidden)

    db.reset()
    db.respond("volunteers.select", ok({ id: "v1", status: "approved" }))
    db.respond("registrations.select", failure)
    expect(await getVolunteerHome(NOW)).toEqual(hidden)

    db.reset()
    db.respond("volunteers.select", ok({ id: "v1", status: "approved" }))
    db.respond("registrations.select", ok([]))
    db.respond("events.select", failure)
    expect(await getVolunteerHome(NOW)).toEqual(hidden)
  })
})
