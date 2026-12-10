import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { db, mockGetUser, storage } = vi.hoisted(() => ({
  db: { current: null as ReturnType<typeof import("@/test/supabaseQueryMock").createQueryMock> | null },
  mockGetUser: vi.fn(),
  storage: {
    files: new Map<string, { size: number; mimetype: string }>(),
    removed: [] as Array<[bucket: string, paths: string[]]>,
  },
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.current!.from(table),
    storage: {
      from: (bucket: string) => ({
        list: async (folder: string, options: { search: string }) => {
          const file = storage.files.get(`${bucket}/${folder}/${options.search}`)
          return { data: file ? [{ name: options.search, metadata: file }] : [], error: null }
        },
        remove: async (paths: string[]) => {
          storage.removed.push([bucket, paths])
          return { data: [], error: null }
        },
      }),
    },
  })),
}))

import { cancelRegistration, registerForEvent } from "./registrations"

const user = { id: "user-1", email: "person@example.com" }
const EVENT_ID = "6f1c2c1e-2a4b-4c55-9a1d-1f0e8b7c6d5a"
const ROLE_ID = "0b6d1a52-6a0c-4c8c-9f43-55a1d1c3e9a1"
const FILE = "volunteer-1/11111111-2222-4333-8444-555555555555.pdf"
const WAIVER = "volunteer-1/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.pdf"
const ok = (data: unknown) => ({ data, error: null })
const question = (overrides: Record<string, unknown> = {}) => ({
  id: "f1",
  organization_id: "org-1",
  event_id: null,
  entity_type: "registration",
  field_name: "Shirt size",
  field_type: "text",
  required: true,
  options: [],
  position: 0,
  description: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...overrides,
})

/** A signed-in approved volunteer, an event with no waiver, and no sign-up yet. */
function signedIn(
  options: {
    event?: Record<string, unknown> | null
    existing?: Record<string, unknown> | null
    questions?: unknown[]
    roles?: unknown[]
    orgWaiver?: string | null
  } = {}
) {
  mockGetUser.mockResolvedValue({ data: { user } })
  db.current!.respond("volunteers.select", ok({ id: "volunteer-1" }))
  db.current!.respond(
    "events.select",
    ok(options.event === undefined ? { organization_id: "org-1", waiver_path: null } : options.event)
  )
  db.current!.respond("registrations.select", ok(options.existing ?? null))
  db.current!.respond("custom_fields.select", ok(options.questions ?? []))
  db.current!.respond("event_roles.select", ok(options.roles ?? []))
  db.current!.respond("organizations.select", ok({ waiver_path: options.orgWaiver ?? null }))
}

beforeEach(() => {
  vi.clearAllMocks()
  db.current = createQueryMock()
  storage.files.clear()
  storage.removed.length = 0
})

describe("registerForEvent", () => {
  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it("returns no-profile when the caller has no volunteer profile", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    db.current!.respond("volunteers.select", ok(null))

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "no-profile" } })
  })

  it("returns event-not-found when the event doesn't exist or isn't visible", async () => {
    signedIn({ event: null })

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "event-not-found" } })
  })

  it("inserts a new registration for the caller's own volunteer_id and says where it landed", async () => {
    signedIn()
    db.current!.respond("registrations.insert", ok({ id: "registration-1", status: "pending" }))

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({
      ok: true,
      data: { id: "registration-1", status: "pending" },
    })
    expect(argsOf(db.current!.find("registrations.insert")[0], "insert")).toEqual([
      { event_id: EVENT_ID, volunteer_id: "volunteer-1", custom_responses: {}, role_id: null },
    ])
    // The organization's questions and this event's own.
    expect(argsOf(db.current!.find("custom_fields.select")[0], "or")).toEqual([
      `event_id.is.null,event_id.eq.${EVENT_ID}`,
    ])
  })

  it("returns a validation error for a missing required registration question", async () => {
    signedIn({ questions: [question()] })

    await expect(registerForEvent(EVENT_ID, {})).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { f1: ["Shirt size is required"] } },
    })
    expect(db.current!.find("registrations.insert")).toHaveLength(0)
  })

  it.each([
    ["registered", "already-registered"],
    ["pending", "already-pending"],
    ["rejected", "rejected"],
  ])("refuses when a %s sign-up already exists", async (status, type) => {
    signedIn({ existing: { id: "registration-1", status } })

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({ ok: false, error: { type } })
  })

  it("re-registers by updating only the status, without asking the questions again", async () => {
    signedIn({ existing: { id: "registration-1", status: "cancelled" }, questions: [question()] })
    db.current!.respond("registrations.update", ok({ id: "registration-1", status: "registered" }))

    await expect(registerForEvent(EVENT_ID, {})).resolves.toEqual({
      ok: true,
      data: { id: "registration-1", status: "registered" },
    })
    expect(argsOf(db.current!.find("registrations.update")[0], "update")).toEqual([{ status: "registered" }])
    expect(db.current!.find("custom_fields.select")).toHaveLength(0)
    expect(db.current!.find("registrations.insert")).toHaveLength(0)
  })

  describe("roles", () => {
    it("asks for a role when the event has roles", async () => {
      signedIn({ roles: [{ id: ROLE_ID }] })

      await expect(registerForEvent(EVENT_ID, {}, {})).resolves.toEqual({
        ok: false,
        error: { type: "validation", fieldErrors: { roleId: ["Choose a role"] } },
      })
    })

    it("saves the chosen role", async () => {
      signedIn({ roles: [{ id: ROLE_ID }] })
      db.current!.respond("registrations.insert", ok({ id: "registration-1", status: "registered" }))

      await registerForEvent(EVENT_ID, {}, { roleId: ROLE_ID })

      expect(argsOf(db.current!.find("registrations.insert")[0], "insert")).toEqual([
        expect.objectContaining({ role_id: ROLE_ID }),
      ])
    })

    it("maps the role's spot limit to role-full", async () => {
      signedIn({ roles: [{ id: ROLE_ID }] })
      db.current!.respond("registrations.insert", { data: null, error: { code: "23514", message: "This role is full" } })

      await expect(registerForEvent(EVENT_ID, {}, { roleId: ROLE_ID })).resolves.toEqual({
        ok: false,
        error: { type: "role-full" },
      })
    })
  })

  describe("file answers", () => {
    const fileQuestion = question({ id: "f2", field_name: "Police check", field_type: "file" })

    it("saves the path of a file uploaded to the volunteer's own folder", async () => {
      signedIn({ questions: [fileQuestion] })
      storage.files.set(`registration-files/${FILE}`, { size: 1000, mimetype: "application/pdf" })
      db.current!.respond("registrations.insert", ok({ id: "registration-1", status: "registered" }))

      await expect(registerForEvent(EVENT_ID, { f2: FILE })).resolves.toMatchObject({ ok: true })
      expect(argsOf(db.current!.find("registrations.insert")[0], "insert")).toEqual([
        expect.objectContaining({ custom_responses: { f2: FILE } }),
      ])
    })

    it("refuses a path outside the volunteer's own folder", async () => {
      signedIn({ questions: [fileQuestion] })

      const result = await registerForEvent(EVENT_ID, { f2: "someone-else/11111111-2222-4333-8444-555555555555.pdf" })

      expect(result).toMatchObject({ ok: false, error: { type: "validation" } })
      expect(storage.removed).toEqual([])
    })

    it("refuses a file storage doesn't hold as a PDF or image of 5 MB or less, and removes it", async () => {
      signedIn({ questions: [fileQuestion] })
      storage.files.set(`registration-files/${FILE}`, { size: 6 * 1024 * 1024, mimetype: "application/pdf" })

      const result = await registerForEvent(EVENT_ID, { f2: FILE })

      expect(result).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { f2: [expect.any(String)] } } })
      expect(storage.removed).toEqual([["registration-files", [FILE]]])
    })

    it("removes the uploaded file when the sign-up itself fails", async () => {
      signedIn({ questions: [fileQuestion] })
      storage.files.set(`registration-files/${FILE}`, { size: 1000, mimetype: "application/pdf" })
      db.current!.respond("registrations.insert", { data: null, error: { code: "23514", message: "This event is full" } })

      await expect(registerForEvent(EVENT_ID, { f2: FILE })).resolves.toEqual({ ok: false, error: { type: "full" } })
      expect(storage.removed).toEqual([["registration-files", [FILE]]])
    })
  })

  describe("waivers", () => {
    const signedWaiver = { path: WAIVER, fileName: "waiver.pdf", fileSize: 1000 }

    it("requires a signed copy when the organization has a waiver", async () => {
      signedIn({ orgWaiver: "org-1/waiver.pdf" })
      db.current!.respond("signed_waivers.select", ok([]))

      await expect(registerForEvent(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "waiver-required" } })
    })

    it("records the signed copy, then registers", async () => {
      signedIn({ event: { organization_id: "org-1", waiver_path: "org-1/event-waiver.pdf" } })
      db.current!.respond("signed_waivers.select", ok([]))
      db.current!.respond("signed_waivers.insert", ok(null))
      db.current!.respond("registrations.insert", ok({ id: "registration-1", status: "registered" }))
      storage.files.set(`signed-waivers/${WAIVER}`, { size: 1000, mimetype: "application/pdf" })

      await expect(registerForEvent(EVENT_ID, {}, { signedWaiver })).resolves.toMatchObject({ ok: true })
      expect(argsOf(db.current!.find("signed_waivers.insert")[0], "insert")).toEqual([
        { volunteer_id: "volunteer-1", event_id: EVENT_ID, storage_path: WAIVER, file_name: "waiver.pdf", file_size: 1000 },
      ])
      // The event's own waiver: the organization's isn't looked up.
      expect(db.current!.find("organizations.select")).toHaveLength(0)
    })

    it("doesn't ask again once this event's waiver is signed", async () => {
      signedIn({ orgWaiver: "org-1/waiver.pdf" })
      db.current!.respond("signed_waivers.select", ok([{ id: "w1" }]))
      db.current!.respond("registrations.insert", ok({ id: "registration-1", status: "registered" }))

      await expect(registerForEvent(EVENT_ID)).resolves.toMatchObject({ ok: true })
      expect(db.current!.find("signed_waivers.insert")).toHaveLength(0)
    })

    it("keeps a recorded waiver when the sign-up fails after it", async () => {
      signedIn({ orgWaiver: "org-1/waiver.pdf" })
      db.current!.respond("signed_waivers.select", ok([]))
      db.current!.respond("signed_waivers.insert", ok(null))
      db.current!.respond("registrations.insert", { data: null, error: { code: "23514", message: "This event is full" } })
      storage.files.set(`signed-waivers/${WAIVER}`, { size: 1000, mimetype: "image/png" })

      await expect(registerForEvent(EVENT_ID, {}, { signedWaiver })).resolves.toEqual({
        ok: false,
        error: { type: "full" },
      })
      expect(storage.removed).toEqual([])
    })

    it("removes an uploaded waiver when the sign-up fails before it is recorded", async () => {
      signedIn({ existing: { id: "registration-1", status: "registered" } })

      await registerForEvent(EVENT_ID, {}, { signedWaiver })

      expect(storage.removed).toEqual([["signed-waivers", [WAIVER]]])
    })
  })

  it("maps an RLS rejection to not-eligible", async () => {
    signedIn()
    db.current!.respond("registrations.insert", {
      data: null,
      error: { code: "42501", message: "new row violates row-level security policy" },
    })

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "not-eligible" } })
  })

  it("maps the database's answer check to a validation error", async () => {
    signedIn()
    db.current!.respond("registrations.insert", { data: null, error: { code: "22023", message: "Shirt size is required" } })

    await expect(registerForEvent(EVENT_ID)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { answers: ["Shirt size is required"] } },
    })
  })
})

describe("cancelRegistration", () => {
  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(cancelRegistration("registration-1")).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })
  })

  it("cancels the caller's own registration (a spot, or a sign-up waiting for staff)", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    db.current!.respond("registrations.update", ok({ id: "registration-1" }))

    await expect(cancelRegistration("registration-1")).resolves.toEqual({ ok: true, data: { id: "registration-1" } })
    expect(argsOf(db.current!.find("registrations.update")[0], "update")).toEqual([{ status: "cancelled" }])
  })

  it("returns not-found when the row doesn't exist or isn't the caller's", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    db.current!.respond("registrations.update", ok(null))

    await expect(cancelRegistration("registration-1")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it.each([
    ["23514", 'violates check constraint "registrations_no_attendance_when_cancelled"'],
    ["55000", "A cancelled registration cannot have attendance"],
  ])("maps the attendance rule (%s) to attendance-recorded", async (code, message) => {
    mockGetUser.mockResolvedValue({ data: { user } })
    db.current!.respond("registrations.update", { data: null, error: { code, message } })

    await expect(cancelRegistration("registration-1")).resolves.toEqual({
      ok: false,
      error: { type: "attendance-recorded" },
    })
  })

  it("returns not-eligible when attendance was recorded or the event is completed", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    db.current!.respond("registrations.update", {
      data: null,
      error: { code: "42501", message: "new row violates row-level security policy" },
    })

    await expect(cancelRegistration("registration-1")).resolves.toEqual({ ok: false, error: { type: "not-eligible" } })
  })
})
