import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { db, mockGetUser, mockRpc } = vi.hoisted(() => ({
  db: { current: null as ReturnType<typeof import("@/test/supabaseQueryMock").createQueryMock> | null },
  mockGetUser: vi.fn(),
  mockRpc: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.current!.from(table),
    rpc: (...args: unknown[]) => mockRpc(...args),
  })),
}))

import { getEventDetails, getMyVolunteerStatus } from "./eventDetails"

const EVENT_ID = "6f1c2c1e-2a4b-4c55-9a1d-1f0e8b7c6d5a"
const user = { id: "user-1", email: "person@example.com" }
const FUTURE = "2999-01-01T12:00:00.000Z"
const event = {
  id: EVENT_ID,
  organization_id: "org-1",
  status: "published",
  title: "Food drive",
  capacity: 10,
  registration_count: 2,
  starts_at: "2999-01-01T09:00:00.000Z",
  ends_at: FUTURE,
  waiver_path: null,
}
const question = {
  id: "f1",
  organization_id: "org-1",
  event_id: null,
  entity_type: "registration" as const,
  field_name: "Shirt size",
  field_type: "text" as const,
  required: true,
  options: [],
  position: 0,
  description: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
}

const ok = (data: unknown) => ({ data, error: null })

function respondDefaults(mock: ReturnType<typeof createQueryMock>, overrides: Record<string, unknown> = {}) {
  const value = (key: string, fallback: unknown) => (key in overrides ? overrides[key] : fallback)
  mock.respond("events.select", ok(value("event", event)))
  mock.respond("custom_fields.select", ok(value("questions", [question])))
  mock.respond("volunteers.select", ok(value("volunteer", { id: "volunteer-1", status: "approved" })))
  mock.respond("event_roles.select", ok(value("roles", [])))
  mock.respond("organizations.select", ok(value("organization", { waiver_path: null, contact_email: null })))
  mock.respond("registrations.select", ok(value("registration", null)))
  mock.respond("signed_waivers.select", ok(value("signed", [])))
  mock.respond("event_documents.select", ok(value("documents", [])))
}

beforeEach(() => {
  vi.clearAllMocks()
  db.current = createQueryMock()
  mockGetUser.mockResolvedValue({ data: { user } })
  mockRpc.mockReturnValue({ maybeSingle: async () => ok({ attended_count: 4, total_hours: "12.5" }) })
})

describe("getEventDetails", () => {
  it("returns not-found for a malformed id without querying", async () => {
    await expect(getEventDetails("not-a-uuid")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(getEventDetails(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it("returns not-found when RLS hides the event", async () => {
    db.current!.respond("events.select", ok(null))

    await expect(getEventDetails(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("returns a backend error when the event query fails", async () => {
    db.current!.respond("events.select", { data: null, error: { code: "XX000", message: "boom" } })

    await expect(getEventDetails(EVENT_ID)).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })

  it("returns the event, its registration questions, and the caller's status", async () => {
    respondDefaults(db.current!)

    const result = await getEventDetails(EVENT_ID)

    expect(result).toEqual({
      ok: true,
      data: {
        event,
        questions: [question],
        registration: null,
        volunteerStatus: "approved",
        roles: [],
        documents: [],
        waiver: null,
        impact: null,
        contactEmail: null,
      },
    })
    const fields = db.current!.find("custom_fields.select")[0]
    expect(argsOf(fields, "eq")).toEqual(["organization_id", "org-1"])
    // The organization's questions and this event's own.
    expect(argsOf(fields, "or")).toEqual([`event_id.is.null,event_id.eq.${EVENT_ID}`])
    expect(argsOf(fields, "order")).toEqual(["position"])
    // Not over yet, so no impact query.
    expect(mockRpc).not.toHaveBeenCalled()
    // No waiver anywhere, so nothing to look up.
    expect(db.current!.find("signed_waivers.select")).toHaveLength(0)
  })

  it("puts the organization's questions before the event's own", async () => {
    const own = { ...question, id: "f2", event_id: EVENT_ID, position: 0 }
    const later = { ...question, id: "f3", position: 1 }
    respondDefaults(db.current!, { questions: [own, later, question] })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data.questions.map((q) => q.id)).toEqual(["f1", "f3", "f2"])
  })

  it("includes the caller's own registration for this event", async () => {
    const registration = { id: "reg-1", status: "pending", attendance_status: null, role_id: "role-1" }
    respondDefaults(db.current!, { registration })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data.registration).toEqual(registration)
    const query = db.current!.find("registrations.select")[0]
    expect(query.chain.filter(([method]) => method === "eq").map(([, args]) => args)).toEqual([
      ["event_id", EVENT_ID],
      ["volunteer_id", "volunteer-1"],
    ])
  })

  it("lists the roles with their spots taken", async () => {
    respondDefaults(db.current!, {
      roles: [
        { id: "r1", name: "Greeter", spots: 2, position: 0, role_registration_count: 2 },
        { id: "r2", name: "Runner", spots: null, position: 1, role_registration_count: null },
      ],
    })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data.roles).toEqual([
      { id: "r1", name: "Greeter", spots: 2, taken: 2 },
      { id: "r2", name: "Runner", spots: null, taken: 0 },
    ])
  })

  it("uses the organization's waiver when the event has none, and says whether it is signed", async () => {
    respondDefaults(db.current!, {
      organization: { waiver_path: "org-1/waiver.pdf", contact_email: "hello@example.org" },
      signed: [{ id: "w1" }],
    })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data.waiver).toEqual({ source: "organization", signed: true })
    expect(result.ok && result.data.contactEmail).toBe("hello@example.org")
    const signed = db.current!.find("signed_waivers.select")[0]
    expect(signed.chain.filter(([method]) => method === "eq").map(([, args]) => args)).toEqual([
      ["volunteer_id", "volunteer-1"],
      ["event_id", EVENT_ID],
    ])
  })

  it("prefers the event's own waiver", async () => {
    respondDefaults(db.current!, {
      event: { ...event, waiver_path: "org-1/event-waiver.pdf" },
      organization: { waiver_path: "org-1/waiver.pdf", contact_email: null },
    })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data.waiver).toEqual({ source: "event", signed: false })
  })

  it("lists documents for an approved volunteer only", async () => {
    respondDefaults(db.current!, { documents: [{ id: "d1", title: "Map", file_size: 2048 }] })

    const approved = await getEventDetails(EVENT_ID)
    expect(approved.ok && approved.data.documents).toEqual([{ id: "d1", title: "Map", file_size: 2048 }])

    db.current = createQueryMock()
    respondDefaults(db.current, { volunteer: { id: "volunteer-1", status: "pending" } })
    const pending = await getEventDetails(EVENT_ID)
    expect(pending.ok && pending.data.documents).toEqual([])
    expect(pending.ok && pending.data.volunteerStatus).toBe("pending")
    expect(db.current.find("event_documents.select")).toHaveLength(0)
  })

  it("adds the Total Impact once the event is over", async () => {
    respondDefaults(db.current!, { event: { ...event, ends_at: "2020-01-01T12:00:00.000Z" } })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data.impact).toEqual({ volunteers: 4, hours: 12.5 })
    expect(mockRpc).toHaveBeenCalledWith("event_impact", { target_event_id: EVENT_ID })
  })

  it("skips the caller's own lookups with no volunteer profile", async () => {
    respondDefaults(db.current!, { volunteer: null })

    const result = await getEventDetails(EVENT_ID)

    expect(result.ok && result.data).toMatchObject({ registration: null, volunteerStatus: null, documents: [] })
    expect(db.current!.find("registrations.select")).toHaveLength(0)
  })

  it("returns a backend error when the questions query fails", async () => {
    db.current!.respond("events.select", ok(event))
    db.current!.respond("custom_fields.select", { data: null, error: { code: "XX000", message: "fields down" } })
    db.current!.respond("volunteers.select", ok(null))
    db.current!.respond("event_roles.select", ok([]))
    db.current!.respond("organizations.select", ok(null))

    await expect(getEventDetails(EVENT_ID)).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})

describe("getMyVolunteerStatus", () => {
  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(getMyVolunteerStatus()).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it("returns the caller's volunteer status", async () => {
    db.current!.respond("volunteers.select", ok({ id: "volunteer-1", status: "pending" }))

    await expect(getMyVolunteerStatus()).resolves.toEqual({ ok: true, data: "pending" })
  })

  it("returns null with no volunteer profile", async () => {
    db.current!.respond("volunteers.select", ok(null))

    await expect(getMyVolunteerStatus()).resolves.toEqual({ ok: true, data: null })
  })
})
