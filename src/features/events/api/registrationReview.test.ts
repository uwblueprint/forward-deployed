import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { reviewRegistrations, setRegistrationRole } from "./registrationReview"

const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const R1 = "50000000-0000-4000-8000-000000000001"
const R2 = "50000000-0000-4000-8000-000000000002"
const R3 = "50000000-0000-4000-8000-000000000003"
const ROLE_ID = "60000000-0000-4000-8000-0000000000c1"
const ok = (data: unknown) => ({ data, error: null })
const refused = (code: string, message = "refused") => ({ data: null, error: { code, message } })

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe.each([
  ["reviewRegistrations", () => reviewRegistrations(EVENT_ID, [R1], "accept")],
  ["setRegistrationRole", () => setRegistrationRole(R1, ROLE_ID)],
])("%s access", (_name, call) => {
  it("is unauthenticated without a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    expect(await call()).toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(db.queries).toHaveLength(0)
  })

  it.each(["volunteer", null])("is forbidden for the role %s", async (role) => {
    mockGetUserRole.mockResolvedValue(role)
    expect(await call()).toEqual({ ok: false, error: { type: "forbidden" } })
    expect(db.queries).toHaveLength(0)
  })
})

describe("reviewRegistrations", () => {
  function pending(...ids: string[]) {
    return ids.map((id, i) => ({ id, status: "pending", created_at: `2026-11-0${i + 1}T00:00:00Z` }))
  }

  it("accepts each waiting sign-up, oldest first, only while still pending", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, status: "published" }))
    db.respond("registrations.select", ok(pending(R1, R2)))
    db.respond("registrations.update", ok({ id: R1 }), ok({ id: R2 }))

    expect(await reviewRegistrations(EVENT_ID, [R2, R1], "accept")).toEqual({
      ok: true,
      data: { reviewed: [R1, R2], failed: [] },
    })
    const [read] = db.find("registrations.select")
    expect(read.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
    expect(read.chain).toContainEqual(["order", ["created_at"]])
    const updates = db.find("registrations.update")
    expect(updates.map((u) => argsOf(u, "update"))).toEqual([[{ status: "registered" }], [{ status: "registered" }]])
    expect(updates[0].chain).toContainEqual(["eq", ["status", "pending"]])
  })

  it("keeps going when the event or a role fills up, and reports each one left waiting", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, status: "published" }))
    db.respond("registrations.select", ok(pending(R1, R2, R3)))
    db.respond(
      "registrations.update",
      ok({ id: R1 }),
      refused("23514", "This role is full"),
      refused("23514", "This event is full")
    )

    expect(await reviewRegistrations(EVENT_ID, [R1, R2, R3], "accept")).toEqual({
      ok: true,
      data: {
        reviewed: [R1],
        failed: [
          { id: R2, reason: "role-full" },
          { id: R3, reason: "full" },
        ],
      },
    })
  })

  it("rejects, and skips sign-ups already reviewed, cancelled or gone", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, status: "cancelled" }))
    db.respond("registrations.select", ok([...pending(R1), { id: R2, status: "registered", created_at: "2026-11-02T00:00:00Z" }]))
    db.respond("registrations.update", ok(null))

    expect(await reviewRegistrations(EVENT_ID, [R1, R2, R3], "reject")).toEqual({
      ok: true,
      data: {
        reviewed: [],
        failed: [
          { id: R3, reason: "not-found" },
          { id: R1, reason: "not-pending" },
          { id: R2, reason: "not-pending" },
        ],
      },
    })
    expect(argsOf(db.find("registrations.update")[0], "update")).toEqual([{ status: "rejected" }])
  })

  it("only accepts for a published event", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, status: "draft" }))
    expect(await reviewRegistrations(EVENT_ID, [R1], "accept")).toEqual({
      ok: false,
      error: { type: "event-closed", status: "draft" },
    })
    expect(db.find("registrations.select")).toHaveLength(0)
  })

  it("validates before reading and treats another organization's event as not found", async () => {
    expect(await reviewRegistrations(EVENT_ID, [], "accept")).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(await reviewRegistrations(EVENT_ID, ["nope"], "accept")).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(await reviewRegistrations(EVENT_ID, [R1], "maybe" as never)).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(mockGetUser).not.toHaveBeenCalled()

    db.respond("events.select", ok(null))
    expect(await reviewRegistrations(EVENT_ID, [R1], "accept")).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("maps a refused write to forbidden and hides other errors per sign-up", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, status: "published" }), ok({ id: EVENT_ID, status: "published" }))
    db.respond("registrations.select", ok(pending(R1)), ok(pending(R1)))
    db.respond("registrations.update", refused("42501"), refused("XX000"))

    expect(await reviewRegistrations(EVENT_ID, [R1], "accept")).toEqual({ ok: false, error: { type: "forbidden" } })
    expect(await reviewRegistrations(EVENT_ID, [R1], "accept")).toEqual({
      ok: true,
      data: { reviewed: [], failed: [{ id: R1, reason: "failed" }] },
    })
  })
})

describe("setRegistrationRole", () => {
  it("moves a sign-up to a role, or to none", async () => {
    db.respond("registrations.update", ok({ id: R1, role_id: ROLE_ID }), ok({ id: R1, role_id: null }))
    expect(await setRegistrationRole(R1, ROLE_ID)).toEqual({ ok: true, data: { id: R1, role_id: ROLE_ID } })
    expect(await setRegistrationRole(R1, null)).toEqual({ ok: true, data: { id: R1, role_id: null } })
    expect(db.find("registrations.update").map((u) => argsOf(u, "update"))).toEqual([[{ role_id: ROLE_ID }], [{ role_id: null }]])
  })

  it("says a full role is full and a missing sign-up or role isn't found", async () => {
    db.respond(
      "registrations.update",
      refused("23514", "This role is full"),
      refused("23503", "violates foreign key constraint"),
      ok(null),
      refused("XX000")
    )
    expect(await setRegistrationRole(R1, ROLE_ID)).toEqual({ ok: false, error: { type: "role-full" } })
    expect(await setRegistrationRole(R1, ROLE_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    expect(await setRegistrationRole(R1, ROLE_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    expect(await setRegistrationRole(R1, ROLE_ID)).toMatchObject({ ok: false, error: { type: "backend" } })
  })

  it("validates ids before writing", async () => {
    expect(await setRegistrationRole("nope", ROLE_ID)).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(await setRegistrationRole(R1, "nope")).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(db.queries).toHaveLength(0)
  })
})
