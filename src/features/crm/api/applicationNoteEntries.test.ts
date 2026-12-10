import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { mockGetUser, mockGetUserRole } = vi.hoisted(() => ({ mockGetUser: vi.fn(), mockGetUserRole: vi.fn() }))
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({ auth: { getUser: mockGetUser }, from: (table: string) => db.from(table) })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: mockGetUserRole }))

import { addApplicationNote, deleteApplicationNote, listApplicationNotes } from "./applicationNoteEntries"

const APP = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"
const NOTE = "7f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"

function signedInAs(role: string) {
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockGetUserRole.mockResolvedValue(role)
}

const entryRow = {
  id: NOTE,
  body: "Called their reference",
  created_at: "2026-11-12T20:40:00Z",
  author_id: "u1",
  author: { first_name: "Amy", last_name: "Wang" },
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
})

describe("addApplicationNote", () => {
  it("adds a trimmed note signed by the database, and returns it as the caller's own", async () => {
    signedInAs("admin")
    db.respond("application_note_entries.insert", { data: entryRow, error: null })

    await expect(addApplicationNote(APP, "  Called their reference ")).resolves.toEqual({
      ok: true,
      data: {
        id: NOTE,
        body: "Called their reference",
        createdAt: "2026-11-12T20:40:00Z",
        authorName: "Amy Wang",
        isOwn: true,
        legacy: false,
      },
    })
    // The author and time come from the database, never from the caller.
    expect(argsOf(db.find("application_note_entries.insert")[0], "insert")).toEqual([
      { application_id: APP, body: "Called their reference" },
    ])
  })

  it.each([
    ["a blank note", APP, "   ", { body: ["Write a note first"] }],
    ["a note over 5000 characters", APP, "x".repeat(5001), { body: ["Keep the note to 5000 characters or fewer"] }],
    ["an application id that isn't one", "nope", "Hi", { applicationId: expect.any(Array) }],
  ])("refuses %s before asking anyone", async (_, applicationId, body, fieldErrors) => {
    await expect(addApplicationNote(applicationId, body)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("refuses a manager without touching the thread", async () => {
    signedInAs("manager")

    await expect(addApplicationNote(APP, "Hi")).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
    expect(db.queries).toHaveLength(0)
  })

  it("reads a row-level security refusal (the admin's own application, say) as not allowed", async () => {
    signedInAs("admin")
    db.respond("application_note_entries.insert", { data: null, error: { code: "42501", message: "rls" } })

    await expect(addApplicationNote(APP, "Hi")).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
  })

  it("needs a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(addApplicationNote(APP, "Hi")).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })
})

describe("deleteApplicationNote", () => {
  it("deletes only a note the caller wrote", async () => {
    signedInAs("admin")
    db.respond("application_note_entries.delete", { data: { id: NOTE }, error: null })

    await expect(deleteApplicationNote(NOTE)).resolves.toEqual({ ok: true, data: { id: NOTE } })
    const query = db.find("application_note_entries.delete")[0]
    expect(query.chain).toContainEqual(["eq", ["id", NOTE]])
    expect(query.chain).toContainEqual(["eq", ["author_id", "u1"]])
  })

  it("reads someone else's note, or one already gone, as not found", async () => {
    signedInAs("admin")
    db.respond("application_note_entries.delete", { data: null, error: null })

    await expect(deleteApplicationNote(NOTE)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("never deletes the old single note", async () => {
    await expect(deleteApplicationNote(`legacy-${APP}`)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })
})

describe("listApplicationNotes", () => {
  it("is for admins only", async () => {
    signedInAs("manager")
    await expect(listApplicationNotes(APP)).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
  })

  it("reports a failed read as a backend error", async () => {
    signedInAs("admin")
    db.respond("application_note_entries.select", { data: null, error: { code: "XX000", message: "boom" } })
    db.respond("application_notes.select", { data: null, error: null })

    await expect(listApplicationNotes(APP)).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
