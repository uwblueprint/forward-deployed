import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { mockStaff } = vi.hoisted(() => ({ mockStaff: vi.fn() }))
vi.mock("@/lib/staff-session", () => ({ requireStaffMembership: mockStaff }))

import { createSeriesEvents, publishEventSeries } from "./eventSeries"

const ORG = "org-1"
const SERIES_ID = "80000000-0000-4000-8000-000000000001"
const db = createQueryMock()
const supabase = { from: (table: string) => db.from(table) } as never
const ok = (data: unknown) => ({ data, error: null })

const first = {
  title: "Sorting shift",
  location: "Hub",
  starts_at: "2026-12-05T14:00:00.000Z",
  ends_at: "2026-12-05T17:00:00.000Z",
  registration_deadline: "2026-12-04T14:00:00.000Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockStaff.mockResolvedValue({ ok: true, data: { supabase, userId: "u1", organizationId: ORG } })
})

describe("createSeriesEvents", () => {
  it("creates the series, then every date in one insert", async () => {
    db.respond("event_series.insert", ok({ id: SERIES_ID }))
    db.respond(
      "events.insert",
      ok([
        { id: "e1", registration_count: null },
        { id: "e2", registration_count: null },
        { id: "e3", registration_count: null },
      ])
    )

    const events = await createSeriesEvents(supabase, ORG, first, { frequency: "weekly", count: 3 })

    expect(events.map((event) => [event.id, event.registration_count])).toEqual([
      ["e1", 0],
      ["e2", 0],
      ["e3", 0],
    ])
    expect(argsOf(db.find("event_series.insert")[0], "insert")?.[0]).toEqual({
      organization_id: ORG,
      frequency: "weekly",
      until_date: null,
      occurrence_count: 3,
    })
    const rows = argsOf(db.find("events.insert")[0], "insert")?.[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(3)
    expect(rows[0]).toEqual({ ...first, organization_id: ORG, series_id: SERIES_ID })
    expect(rows[2]).toMatchObject({
      title: "Sorting shift",
      starts_at: "2026-12-19T14:00:00.000Z",
      ends_at: "2026-12-19T17:00:00.000Z",
      registration_deadline: "2026-12-18T14:00:00.000Z",
      series_id: SERIES_ID,
    })
  })

  it("deletes the series again when the events can't be inserted", async () => {
    db.respond("event_series.insert", ok({ id: SERIES_ID }))
    db.respond("events.insert", { data: null, error: { code: "23514", message: "check" } })
    db.respond("event_series.delete", ok(null))

    await expect(
      createSeriesEvents(supabase, ORG, first, { frequency: "daily", untilDate: "2026-12-07" })
    ).rejects.toMatchObject({ code: "23514" })
    expect(db.find("event_series.delete")[0].chain).toContainEqual(["eq", ["id", SERIES_ID]])
  })

  it("throws when the series can't be created", async () => {
    db.respond("event_series.insert", { data: null, error: { code: "42501", message: "denied" } })
    await expect(createSeriesEvents(supabase, ORG, first, { frequency: "daily", count: 2 })).rejects.toMatchObject({
      code: "42501",
    })
    expect(db.find("events.insert")).toHaveLength(0)
  })
})

describe("publishEventSeries", () => {
  it("publishes the series' upcoming drafts in one update", async () => {
    db.respond("events.update", ok([{ id: "e1" }, { id: "e2" }]))
    await expect(publishEventSeries(SERIES_ID)).resolves.toEqual({ ok: true, data: { published: 2 } })
    const [update] = db.find("events.update")
    expect(argsOf(update, "update")?.[0]).toEqual({ status: "published" })
    expect(update.chain).toContainEqual(["eq", ["series_id", SERIES_ID]])
    expect(update.chain).toContainEqual(["eq", ["status", "draft"]])
    expect(argsOf(update, "gt")?.[0]).toBe("starts_at")
  })

  it("treats a malformed id as not found and checks the caller", async () => {
    await expect(publishEventSeries("nope")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    mockStaff.mockResolvedValue({ ok: false, error: { type: "forbidden" } })
    await expect(publishEventSeries(SERIES_ID)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(db.queries).toHaveLength(0)
  })

  it("maps an RLS rejection to forbidden", async () => {
    db.respond("events.update", { data: null, error: { code: "42501", message: "denied" } })
    await expect(publishEventSeries(SERIES_ID)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
  })
})
