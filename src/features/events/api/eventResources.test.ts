import { beforeEach, describe, expect, it, vi } from "vitest"

import { createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { getEventResources } from "./eventResources"

const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const SERIES_ID = "70000000-0000-4000-8000-0000000000d1"
const ok = (data: unknown) => ({ data, error: null })

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue("admin")
})

describe("getEventResources", () => {
  it("lists roles with how full each is and documents by their stored type, without a series", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, series_id: null }))
    db.respond("event_roles.select", ok([{ id: "role-1", name: "Setup", spots: 4, position: 0, role_registration_count: 2 }]))
    db.respond(
      "event_documents.select",
      ok([{ id: "doc-1", title: "Parking map", storage_path: "org-1/abc.PDF", file_size: 2048, created_at: "x" }])
    )

    expect(await getEventResources(EVENT_ID)).toEqual({
      ok: true,
      data: {
        roles: [{ id: "role-1", name: "Setup", spots: 4, filled: 2 }],
        documents: [{ id: "doc-1", title: "Parking map", extension: "pdf", fileSize: 2048 }],
        series: null,
      },
    })
    expect(db.find("event_series.select")).toHaveLength(0)
  })

  it("places the event in its series with the dates either side", async () => {
    db.respond("events.select", ok({ id: EVENT_ID, series_id: SERIES_ID }))
    db.respond("event_roles.select", ok([]))
    db.respond("event_documents.select", ok([]))
    db.respond("event_series.select", ok({ id: SERIES_ID, frequency: "weekly", until_date: null, occurrence_count: 3 }))
    const first = { id: "e0", starts_at: "2026-11-14T15:00:00Z", ends_at: "2026-11-14T17:00:00Z" }
    const third = { id: "e2", starts_at: "2026-11-28T15:00:00Z", ends_at: "2026-11-28T17:00:00Z" }
    db.respond("events.select", ok([first, { id: EVENT_ID, starts_at: "x", ends_at: "y" }, third]))

    const result = await getEventResources(EVENT_ID)
    expect(result.ok && result.data.series).toEqual({
      frequency: "weekly",
      untilDate: null,
      occurrenceCount: 3,
      position: 2,
      total: 3,
      previous: first,
      next: third,
    })
    expect(db.find("events.select")[1].chain).toContainEqual(["eq", ["series_id", SERIES_ID]])
  })

  it("treats a malformed id or another organization's event as not found", async () => {
    expect(await getEventResources("nope")).toEqual({ ok: false, error: { type: "not-found" } })
    db.respond("events.select", ok(null))
    expect(await getEventResources(EVENT_ID)).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("is staff-only and hides database errors", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    expect(await getEventResources(EVENT_ID)).toEqual({ ok: false, error: { type: "forbidden" } })

    mockGetUserRole.mockResolvedValue("admin")
    db.respond("events.select", ok({ id: EVENT_ID, series_id: null }))
    db.respond("event_roles.select", { data: null, error: { code: "XX000", message: "boom" } })
    db.respond("event_documents.select", ok([]))
    expect(await getEventResources(EVENT_ID)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})
