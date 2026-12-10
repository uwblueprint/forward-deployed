import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

import { testEvent } from "../components/testEvent"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { getEventCategories, getStaffEvent } from "./staffEvent"

const ok = (data: unknown) => ({ data, error: null })
const failure = { data: null, error: { code: "XX000", message: "relation secret does not exist" } }
const draft = testEvent({ status: "draft" })

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe.each([
  ["getStaffEvent", () => getStaffEvent(draft.id)],
  ["getEventCategories", () => getEventCategories()],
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

describe("getStaffEvent", () => {
  it("returns a draft with its registration count", async () => {
    db.respond("events.select", ok(draft))

    expect(await getStaffEvent(draft.id)).toEqual({ ok: true, data: draft })
    const [query] = db.find("events.select")
    expect(argsOf(query, "select")).toEqual(["*, registration_count, pending_count"])
    expect(argsOf(query, "eq")).toEqual(["id", draft.id])
  })

  it("reads a missing event, or one RLS hides, as not found", async () => {
    db.respond("events.select", ok(null))

    expect(await getStaffEvent(draft.id)).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("doesn't send a malformed id to the database", async () => {
    expect(await getStaffEvent("not-an-id")).toEqual({ ok: false, error: { type: "not-found" } })
    expect(db.queries).toHaveLength(0)
  })

  it("hides the database's message on a failure", async () => {
    db.respond("events.select", failure)

    const result = await getStaffEvent(draft.id)
    expect(result.ok).toBe(false)
    expect(JSON.stringify(result)).not.toContain("secret")
  })
})

describe("getEventCategories", () => {
  it("returns the organization's categories, skipping anything that isn't text", async () => {
    db.respond("memberships.select", ok({ organization_id: "org-1" }))
    db.respond("organizations.select", ok({ settings: { event_categories: ["Food security", 4, "Outreach"], skills: ["x"] } }))

    expect(await getEventCategories()).toEqual({ ok: true, data: ["Food security", "Outreach"] })
    expect(argsOf(db.find("organizations.select")[0], "eq")).toEqual(["id", "org-1"])
  })

  it.each([null, { settings: null }, { settings: {} }, { settings: { event_categories: "Outreach" } }])(
    "returns none when settings are %j",
    async (row) => {
      db.respond("memberships.select", ok({ organization_id: "org-1" }))
      db.respond("organizations.select", ok(row))

      expect(await getEventCategories()).toEqual({ ok: true, data: [] })
    }
  )

  it("is forbidden without a membership", async () => {
    db.respond("memberships.select", ok(null))

    expect(await getEventCategories()).toEqual({ ok: false, error: { type: "forbidden" } })
  })

  it("hides the database's message on a failure", async () => {
    db.respond("memberships.select", ok({ organization_id: "org-1" }))
    db.respond("organizations.select", failure)

    const result = await getEventCategories()
    expect(result.ok).toBe(false)
    expect(JSON.stringify(result)).not.toContain("secret")
  })
})
