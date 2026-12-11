import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  mockGetUser,
  mockGetUserRole,
  mockEventMaybeSingle,
  mockRegistrations,
  mockRead,
  mockUpdate,
  mockBulkUpdate,
  mockFields,
  updateCalls,
  calls,
} = vi.hoisted(() => ({
  mockRead: vi.fn(),
  mockUpdate: vi.fn(),
  mockBulkUpdate: vi.fn(),
  mockFields: vi.fn(),
  updateCalls: [] as [string, unknown[]][],
  mockGetUser: vi.fn(),
  mockGetUserRole: vi.fn(),
  mockEventMaybeSingle: vi.fn(),
  mockRegistrations: vi.fn(),
  calls: [] as [string, unknown[]][],
}))

// A registrations query that records its chain and resolves when ordered.
function registrationsQuery() {
  const query: Record<string, unknown> = {}
  for (const method of ["select", "eq"]) {
    query[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return query
    }
  }
  query.order = (...args: unknown[]) => {
    calls.push(["order", args])
    return mockRegistrations()
  }
  query.maybeSingle = mockRead
  query.update = (...args: unknown[]) => {
    updateCalls.push(["update", args])
    const chain: Record<string, unknown> = {}
    for (const method of ["eq", "in", "select"]) {
      chain[method] = (...a: unknown[]) => {
        updateCalls.push([method, a])
        return chain
      }
    }
    chain.maybeSingle = mockUpdate
    // The bulk update awaits the chain itself.
    chain.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(mockBulkUpdate()).then(resolve, reject)
    return chain
  }
  return query
}

// A custom_fields query: the organization's questions (`is("event_id", null)`) or the event's own.
function fieldsQuery() {
  let scope = "event"
  const query: Record<string, unknown> = {}
  query.select = () => query
  query.eq = () => query
  query.is = (column: string, value: unknown) => {
    if (column === "event_id" && value === null) scope = "organization"
    return query
  }
  query.order = (column: string) => (column === "id" ? mockFields(scope) : query)
  return query
}

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => {
      if (table === "events") return { select: () => ({ eq: () => ({ maybeSingle: mockEventMaybeSingle }) }) }
      if (table === "registrations") return registrationsQuery()
      if (table === "custom_fields") return fieldsQuery()
      throw new Error(`unexpected table: ${table}`)
    },
  })),
}))

vi.mock("@/lib/user-role", () => ({ getUserRole: mockGetUserRole }))

import { getEventRegistrations, setAttendance, setAttendanceBulk, setAttendanceHours } from "./eventRegistrations"

const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const rows = [
  {
    id: "r1",
    event_id: EVENT_ID,
    status: "registered",
    attendance_status: null,
    hours: null,
    custom_responses: {},
    questions: [],
    created_at: "2026-11-01T00:00:00+00:00",
    updated_at: "2026-11-01T00:00:00+00:00",
    volunteer: { id: "v1", status: "approved", user: { first_name: "Maya", last_name: "Chen", email: "maya@example.com" } },
  },
]

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  updateCalls.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockGetUserRole.mockResolvedValue("admin")
  mockEventMaybeSingle.mockResolvedValue({ data: { id: EVENT_ID }, error: null })
  mockRegistrations.mockResolvedValue({ data: rows, error: null })
})

describe("getEventRegistrations", () => {
  it("returns the event's registrations with volunteer records and attendance, oldest first", async () => {
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({ ok: true, data: rows })
    expect(calls).toEqual([
      [
        "select",
        [
          "id, event_id, status, attendance_status, hours, role_id, custom_responses, questions, created_at, updated_at, volunteer:volunteers(*, user:users(first_name, last_name, email), availability:volunteer_availability(weekday, shift))",
        ],
      ],
      ["eq", ["event_id", EVENT_ID]],
      ["order", ["created_at"]],
    ])
  })

  it("labels answers saved before question snapshots with the organization's questions, then the event's own", async () => {
    const shared = [{ id: "q1", field_name: "Dietary needs", field_type: "text", options: [], required: false }]
    const own = [{ id: "q2", field_name: "Shift", field_type: "select", options: ["AM"], required: false }]
    const old = { ...rows[0], id: "r2", custom_responses: { q1: "Vegetarian" } }
    mockRegistrations.mockResolvedValue({ data: [rows[0], old], error: null })
    mockFields.mockImplementation(async (scope: string) => ({ data: scope === "organization" ? shared : own, error: null }))
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({
      ok: true,
      data: [rows[0], { ...old, questions: [...shared, ...own] }],
    })
    expect(mockFields.mock.calls.map(([scope]) => scope).sort()).toEqual(["event", "organization"])
  })

  it("doesn't read the questions when every sign-up has its snapshot", async () => {
    await getEventRegistrations(EVENT_ID)
    expect(mockFields).not.toHaveBeenCalled()
  })

  it("filters by status when asked", async () => {
    await getEventRegistrations(EVENT_ID, { status: "cancelled" })
    expect(calls).toContainEqual(["eq", ["status", "cancelled"]])
  })

  it("returns an empty list for an event with no registrations", async () => {
    mockRegistrations.mockResolvedValue({ data: [], error: null })
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({ ok: true, data: [] })
  })

  it("lets managers read registrations", async () => {
    mockGetUserRole.mockResolvedValue("manager")
    expect((await getEventRegistrations(EVENT_ID)).ok).toBe(true)
  })

  it("rejects signed-out callers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it.each([["volunteer"], [null]])("forbids a %s caller without querying", async (role) => {
    mockGetUserRole.mockResolvedValue(role)
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockEventMaybeSingle).not.toHaveBeenCalled()
    expect(mockRegistrations).not.toHaveBeenCalled()
  })

  it("reports another organization's event (hidden by RLS) as not found", async () => {
    mockEventMaybeSingle.mockResolvedValue({ data: null, error: null })
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockRegistrations).not.toHaveBeenCalled()
  })

  it("treats a malformed id as not found without querying", async () => {
    await expect(getEventRegistrations("not-a-uuid")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockEventMaybeSingle).not.toHaveBeenCalled()
  })

  it("filters by the review statuses too", async () => {
    await getEventRegistrations(EVENT_ID, { status: "pending" })
    expect(calls).toContainEqual(["eq", ["status", "pending"]])
  })

  it("rejects an unknown status filter before querying", async () => {
    const result = await getEventRegistrations(EVENT_ID, { status: "attended" as never })
    expect(result).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { status: expect.any(Array) } } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("accepts a null filter from the client", async () => {
    expect((await getEventRegistrations(EVENT_ID, null as never)).ok).toBe(true)
  })

  it("accepts non-RFC ids that Postgres allows", async () => {
    const id = "40000000-0000-0000-0000-0000000000a1"
    expect((await getEventRegistrations(id)).ok).toBe(true)
  })

  it("passes database errors through as backend errors", async () => {
    mockRegistrations.mockResolvedValue({ data: null, error: { message: "boom" } })
    await expect(getEventRegistrations(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })
})

describe("setAttendance", () => {
  const REGISTRATION_ID = "50000000-0000-4000-8000-0000000000a1"
  const started = { status: "registered", event: { starts_at: "2020-01-01T09:00:00+00:00" } }

  beforeEach(() => {
    mockRead.mockResolvedValue({ data: started, error: null })
  })

  it("marks a registration attended and returns it", async () => {
    const updated = { ...rows[0], attendance_status: "attended" }
    mockUpdate.mockResolvedValue({ data: updated, error: null })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: true, data: updated })
    expect(updateCalls.slice(0, 3)).toEqual([
      ["update", [{ attendance_status: "attended" }]],
      ["eq", ["id", REGISTRATION_ID]],
      ["eq", ["status", "registered"]],
    ])
  })

  it("lets managers correct attendance to no-show, dropping any hours set earlier", async () => {
    mockGetUserRole.mockResolvedValue("manager")
    mockUpdate.mockResolvedValue({ data: { ...rows[0], attendance_status: "no_show" }, error: null })
    expect((await setAttendance(REGISTRATION_ID, "no_show")).ok).toBe(true)
    expect(updateCalls[0]).toEqual(["update", [{ attendance_status: "no_show", hours: null }]])
  })

  it.each([["volunteer"], [null]])("forbids a %s caller without writing", async (role) => {
    mockGetUserRole.mockResolvedValue(role)
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(updateCalls).toEqual([])
  })

  it("rejects signed-out callers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it("never sends null or an unknown value, and rejects a malformed id", async () => {
    for (const value of [null, "late"]) {
      const result = await setAttendance(REGISTRATION_ID, value as never)
      expect(result).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { attendance: expect.any(Array) } } })
    }
    const badId = await setAttendance("nope", "attended")
    expect(badId).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { registrationId: expect.any(Array) } } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("reports another organization's registration (hidden by RLS) as not found", async () => {
    mockRead.mockResolvedValue({ data: null, error: null })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(updateCalls).toEqual([])
  })

  it("refuses a cancelled registration without writing", async () => {
    mockRead.mockResolvedValue({ data: { ...started, status: "cancelled" }, error: null })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-not-allowed", reason: "registration-cancelled" },
    })
    expect(updateCalls).toEqual([])
  })

  it("refuses an event that hasn't started without writing", async () => {
    mockRead.mockResolvedValue({ data: { ...started, event: { starts_at: "2099-01-01T09:00:00+00:00" } }, error: null })
    await expect(setAttendance(REGISTRATION_ID, "no_show")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-not-allowed", reason: "event-not-started" },
    })
    expect(updateCalls).toEqual([])
  })

  it("refuses if the registration was cancelled between the check and the write", async () => {
    mockRead
      .mockResolvedValueOnce({ data: started, error: null })
      .mockResolvedValueOnce({ data: { status: "cancelled" }, error: null })
    mockUpdate.mockResolvedValue({ data: null, error: null })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-not-allowed", reason: "registration-cancelled" },
    })
  })

  it("reports a registration removed between the check and the write as not found", async () => {
    mockRead.mockResolvedValueOnce({ data: started, error: null }).mockResolvedValueOnce({ data: null, error: null })
    mockUpdate.mockResolvedValue({ data: null, error: null })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("refuses if the database attendance rule fires (start moved later after the check)", async () => {
    mockUpdate.mockResolvedValue({ data: null, error: { code: "55000", message: "Attendance cannot be recorded before the event starts" } })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-not-allowed", reason: "event-not-started" },
    })
  })

  it("maps a database rejection to forbidden and other errors to backend", async () => {
    mockUpdate.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    mockUpdate.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } })
    await expect(setAttendance(REGISTRATION_ID, "attended")).resolves.toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })
})

describe("setAttendanceBulk", () => {
  const IDS = ["50000000-0000-4000-8000-0000000000a1", "50000000-0000-4000-8000-0000000000a2"]

  beforeEach(() => {
    mockEventMaybeSingle.mockResolvedValue({ data: { id: EVENT_ID, starts_at: "2020-01-01T09:00:00+00:00" }, error: null })
    mockBulkUpdate.mockResolvedValue({ data: [{ id: IDS[0] }, { id: IDS[1] }], error: null })
  })

  it("marks registered sign-ups of the event and says how many changed", async () => {
    await expect(setAttendanceBulk(EVENT_ID, IDS, "attended")).resolves.toEqual({ ok: true, data: { updated: 2 } })
    expect(updateCalls).toEqual([
      ["update", [{ attendance_status: "attended" }]],
      ["eq", ["event_id", EVENT_ID]],
      ["eq", ["status", "registered"]],
      ["in", ["id", IDS]],
      ["select", ["id"]],
    ])
  })

  it("drops hours for no-shows and reports skipped (cancelled) sign-ups through the count", async () => {
    mockBulkUpdate.mockResolvedValue({ data: [{ id: IDS[0] }], error: null })
    await expect(setAttendanceBulk(EVENT_ID, IDS, "no_show")).resolves.toEqual({ ok: true, data: { updated: 1 } })
    expect(updateCalls[0]).toEqual(["update", [{ attendance_status: "no_show", hours: null }]])
  })

  it("validates before reading anything", async () => {
    for (const [eventId, ids, attendance] of [
      ["nope", IDS, "attended"],
      [EVENT_ID, [], "attended"],
      [EVENT_ID, ["nope"], "attended"],
      [EVENT_ID, IDS, null],
    ] as const) {
      const result = await setAttendanceBulk(eventId, ids as string[], attendance as never)
      expect(result).toMatchObject({ ok: false, error: { type: "validation" } })
    }
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it.each([["volunteer"], [null]])("forbids a %s caller without writing", async (role) => {
    mockGetUserRole.mockResolvedValue(role)
    await expect(setAttendanceBulk(EVENT_ID, IDS, "attended")).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(updateCalls).toEqual([])
  })

  it("reports a missing event as not found and refuses one that hasn't started", async () => {
    mockEventMaybeSingle.mockResolvedValueOnce({ data: null, error: null })
    await expect(setAttendanceBulk(EVENT_ID, IDS, "attended")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    mockEventMaybeSingle.mockResolvedValueOnce({ data: { id: EVENT_ID, starts_at: "2099-01-01T09:00:00+00:00" }, error: null })
    await expect(setAttendanceBulk(EVENT_ID, IDS, "attended")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-not-allowed", reason: "event-not-started" },
    })
    expect(updateCalls).toEqual([])
  })

  it("maps database refusals", async () => {
    mockBulkUpdate.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } })
    await expect(setAttendanceBulk(EVENT_ID, IDS, "attended")).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    mockBulkUpdate.mockResolvedValue({ data: null, error: { code: "55000", message: "not started" } })
    await expect(setAttendanceBulk(EVENT_ID, IDS, "attended")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-not-allowed", reason: "event-not-started" },
    })
    mockBulkUpdate.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } })
    expect(await setAttendanceBulk(EVENT_ID, IDS, "attended")).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})

describe("setAttendanceHours", () => {
  const REGISTRATION_ID = "50000000-0000-4000-8000-0000000000a1"

  it.each([[1.5], [0], [24], [null]])("saves %s hours for someone marked attended", async (hours) => {
    mockUpdate.mockResolvedValue({ data: { id: REGISTRATION_ID, hours }, error: null })
    await expect(setAttendanceHours(REGISTRATION_ID, hours)).resolves.toEqual({ ok: true, data: { id: REGISTRATION_ID, hours } })
    expect(updateCalls).toEqual([
      ["update", [{ hours }]],
      ["eq", ["id", REGISTRATION_ID]],
      ["eq", ["status", "registered"]],
      ["eq", ["attendance_status", "attended"]],
      ["select", ["id, hours"]],
    ])
  })

  it.each([[-1], [24.25], [1.1], [Number.NaN]])("refuses %s hours before writing", async (hours) => {
    expect(await setAttendanceHours(REGISTRATION_ID, hours)).toMatchObject({
      ok: false,
      error: { type: "validation", fieldErrors: { hours: expect.any(Array) } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("refuses callers who aren't staff", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    await expect(setAttendanceHours(REGISTRATION_ID, 2)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(updateCalls).toEqual([])
  })

  it("says hours need attendance when the sign-up isn't marked attended, and not found when it's gone", async () => {
    mockUpdate.mockResolvedValue({ data: null, error: null })
    mockRead.mockResolvedValueOnce({ data: { id: REGISTRATION_ID }, error: null })
    await expect(setAttendanceHours(REGISTRATION_ID, 2)).resolves.toEqual({ ok: false, error: { type: "hours-not-allowed" } })
    mockRead.mockResolvedValueOnce({ data: null, error: null })
    await expect(setAttendanceHours(REGISTRATION_ID, 2)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("maps database refusals", async () => {
    mockUpdate.mockResolvedValue({ data: null, error: { code: "23514", message: "registrations_hours_only_when_attended" } })
    await expect(setAttendanceHours(REGISTRATION_ID, 2)).resolves.toEqual({ ok: false, error: { type: "hours-not-allowed" } })
    mockUpdate.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } })
    await expect(setAttendanceHours(REGISTRATION_ID, 2)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    vi.spyOn(console, "error").mockImplementation(() => {})
    mockUpdate.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } })
    expect(await setAttendanceHours(REGISTRATION_ID, 2)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})
