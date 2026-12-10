import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { addVolunteerToEvent, getVolunteersToAdd } from "./staffRegistrations"

const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const VOLUNTEER_ID = "30000000-0000-4000-8000-0000000000b1"
const ROLE_ID = "60000000-0000-4000-8000-0000000000c1"
const ok = (data: unknown) => ({ data, error: null })
const failure = (code: string) => ({ data: null, error: { code, message: "refused" } })

const question = {
  id: "q1",
  organization_id: "org-1",
  entity_type: "registration",
  field_name: "T-shirt size",
  field_type: "select",
  options: ["S", "M", "L"],
  required: true,
  position: 0,
  description: null,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
}

function volunteer(id: string, first: string, last: string, email: string | null = `${first.toLowerCase()}@example.com`) {
  return { id, user: { first_name: first, last_name: last, email } }
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe.each([
  ["getVolunteersToAdd", () => getVolunteersToAdd(EVENT_ID)],
  ["addVolunteerToEvent", () => addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)],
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

describe("getVolunteersToAdd", () => {
  it("lists approved volunteers who aren't signed up yet, by name, with the sign-up questions and roles", async () => {
    const eventQuestion = { ...question, id: "q2", field_name: "Shift", event_id: EVENT_ID }
    db.respond("events.select", ok({ id: EVENT_ID }))
    db.respond("registrations.select", ok([{ volunteer_id: "v2" }]))
    db.respond("custom_fields.select", ok([question]), ok([eventQuestion]))
    db.respond("event_roles.select", ok([{ id: "role-1", name: "Setup", spots: 3, role_registration_count: 3 }]))
    db.respond(
      "volunteers.select",
      ok([volunteer("v1", "Zoe", "Park"), volunteer("v2", "Ann", "Lee"), volunteer("v3", "Bo", "Chen", null)])
    )

    expect(await getVolunteersToAdd(EVENT_ID)).toEqual({
      ok: true,
      data: {
        volunteers: [
          { id: "v3", name: "Bo Chen", email: null },
          { id: "v1", name: "Zoe Park", email: "zoe@example.com" },
        ],
        questions: [question, eventQuestion],
        roles: [{ id: "role-1", name: "Setup", spots: 3, filled: 3 }],
      },
    })
    const [taken] = db.find("registrations.select")
    expect(taken.chain).toContainEqual(["eq", ["status", "registered"]])
    const [volunteers] = db.find("volunteers.select")
    expect(volunteers.chain).toContainEqual(["eq", ["status", "approved"]])
    expect(argsOf(volunteers, "range")).toEqual([0, 999])
  })

  it("asks only the organization-wide questions and this event's own, never every question in the organization", async () => {
    db.respond("events.select", ok({ id: EVENT_ID }))
    db.respond("registrations.select", ok([]))
    db.respond("custom_fields.select", ok([]), ok([]))
    db.respond("event_roles.select", ok([]))
    db.respond("volunteers.select", ok([]))

    await getVolunteersToAdd(EVENT_ID)
    const [shared, own] = db.find("custom_fields.select")
    expect(shared.chain).toContainEqual(["is", ["event_id", null]])
    expect(own.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
    expect(db.find("event_roles.select")[0].chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
  })

  it("reads every page of volunteers", async () => {
    db.respond("events.select", ok({ id: EVENT_ID }))
    db.respond("registrations.select", ok([]))
    db.respond("custom_fields.select", ok([]), ok([]))
    db.respond("event_roles.select", ok([]))
    const fullPage = Array.from({ length: 1000 }, (_, i) => volunteer(`v${String(i).padStart(4, "0")}`, "Sam", `N${i}`))
    db.respond("volunteers.select", ok(fullPage), ok([volunteer("last", "Zed", "Last")]))

    const result = await getVolunteersToAdd(EVENT_ID)
    expect(result.ok && result.data.volunteers).toHaveLength(1001)
    expect(argsOf(db.find("volunteers.select")[1], "range")).toEqual([1000, 1999])
  })

  it("treats a malformed id or another organization's event as not found", async () => {
    expect(await getVolunteersToAdd("nope")).toEqual({ ok: false, error: { type: "not-found" } })
    expect(db.queries).toHaveLength(0)

    db.respond("events.select", ok(null))
    expect(await getVolunteersToAdd(EVENT_ID)).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("hides database errors", async () => {
    db.respond("events.select", ok({ id: EVENT_ID }))
    db.respond("registrations.select", failure("XX000"))
    db.respond("custom_fields.select", ok([]), ok([]))
    db.respond("event_roles.select", ok([]))
    expect(await getVolunteersToAdd(EVENT_ID)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})

describe("addVolunteerToEvent", () => {
  function reads({
    event = { id: EVENT_ID, status: "published" },
    person = { id: VOLUNTEER_ID, status: "approved" },
    existing = null,
  }: { event?: unknown; person?: unknown; existing?: unknown } = {}) {
    db.respond("events.select", ok(event))
    db.respond("volunteers.select", ok(person))
    db.respond("registrations.select", ok(existing))
  }

  it("signs the volunteer up with the answers staff entered", async () => {
    reads()
    db.respond("custom_fields.select", ok([question]), ok([]))
    db.respond("registrations.insert", ok({ id: "r1" }))

    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, { q1: "M", stray: "x" })).toEqual({ ok: true, data: { id: "r1" } })
    const [insert] = db.find("registrations.insert")
    expect(argsOf(insert, "insert")).toEqual([{ event_id: EVENT_ID, volunteer_id: VOLUNTEER_ID, custom_responses: { q1: "M" } }])
    const [shared, own] = db.find("custom_fields.select")
    expect(shared.chain).toContainEqual(["is", ["event_id", null]])
    expect(own.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
  })

  it("signs them up for the role staff chose", async () => {
    reads()
    db.respond("custom_fields.select", ok([]), ok([]))
    db.respond("registrations.insert", ok({ id: "r1" }))

    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, {}, ROLE_ID)).toEqual({ ok: true, data: { id: "r1" } })
    const [insert] = db.find("registrations.insert")
    expect(argsOf(insert, "insert")).toEqual([
      { event_id: EVENT_ID, volunteer_id: VOLUNTEER_ID, custom_responses: {}, role_id: ROLE_ID },
    ])
  })

  it("refuses to sign anyone up when the event asks a required file question", async () => {
    reads()
    db.respond("custom_fields.select", ok([]), ok([{ ...question, id: "q9", field_type: "file", field_name: "Police check" }]))

    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, {})).toEqual({
      ok: false,
      error: { type: "file-required", question: "Police check" },
    })
    expect(db.find("registrations.insert")).toHaveLength(0)
  })

  it("lets an optional file question go unanswered", async () => {
    reads()
    db.respond("custom_fields.select", ok([]), ok([{ ...question, id: "q9", field_type: "file", required: false }]))
    db.respond("registrations.insert", ok({ id: "r1" }))
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, {})).toEqual({ ok: true, data: { id: "r1" } })
  })

  it("checks required questions before writing", async () => {
    reads()
    db.respond("custom_fields.select", ok([question]), ok([]))

    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, {})).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { q1: ["T-shirt size is required"] } },
    })
    expect(db.find("registrations.insert")).toHaveLength(0)
  })

  it("moves an earlier sign-up to the chosen role", async () => {
    reads({ existing: { id: "r9", status: "cancelled" } })
    db.respond("registrations.update", ok({ id: "r9" }))

    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, {}, ROLE_ID)).toEqual({ ok: true, data: { id: "r9" } })
    expect(argsOf(db.find("registrations.update")[0], "update")).toEqual([{ status: "registered", role_id: ROLE_ID }])
  })

  it.each(["cancelled", "pending", "rejected"])("signs a %s sign-up back up on its own row", async (status) => {
    reads({ existing: { id: "r9", status } })
    db.respond("registrations.update", ok({ id: "r9" }))

    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: true, data: { id: "r9" } })
    const [update] = db.find("registrations.update")
    expect(argsOf(update, "update")).toEqual([{ status: "registered" }])
    expect(update.chain).toContainEqual(["eq", ["status", status]])
    expect(db.find("registrations.insert")).toHaveLength(0)
  })

  it("says so when someone else signed them up first", async () => {
    reads({ existing: { id: "r9", status: "registered" } })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error: { type: "already-registered" } })

    reads({ existing: { id: "r9", status: "cancelled" } })
    db.respond("registrations.update", ok(null))
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error: { type: "already-registered" } })
  })

  it.each(["draft", "cancelled", "completed"])("refuses a %s event", async (status) => {
    reads({ event: { id: EVENT_ID, status } })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error: { type: "event-closed", status } })
  })

  it("refuses missing events, missing volunteers and volunteers who aren't approved", async () => {
    reads({ event: null })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    reads({ person: null })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error: { type: "volunteer-not-found" } })
    reads({ person: { id: VOLUNTEER_ID, status: "pending" } })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error: { type: "not-approved" } })
  })

  it("rejects malformed ids before reading", async () => {
    expect(await addVolunteerToEvent("nope", VOLUNTEER_ID)).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(await addVolunteerToEvent(EVENT_ID, "nope")).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID, {}, "nope")).toMatchObject({ ok: false, error: { type: "validation" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it.each([
    ["23514", "This event is full", { type: "full" }],
    ["23514", "This role is full", { type: "role-full" }],
    ["23503", "violates foreign key constraint", { type: "role-not-found" }],
    ["23505", "refused", { type: "already-registered" }],
    ["42501", "refused", { type: "forbidden" }],
    ["22023", "refused", { type: "validation", fieldErrors: { answers: ["refused"] } }],
  ])("maps the database's %s (%s)", async (code, message, error) => {
    reads()
    db.respond("custom_fields.select", ok([]), ok([]))
    db.respond("registrations.insert", { data: null, error: { code, message } })
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toEqual({ ok: false, error })
  })

  it("hides other database errors", async () => {
    reads()
    db.respond("custom_fields.select", ok([]), ok([]))
    db.respond("registrations.insert", failure("XX000"))
    expect(await addVolunteerToEvent(EVENT_ID, VOLUNTEER_ID)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})
