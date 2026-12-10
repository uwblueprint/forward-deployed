import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockMembership, mockRepo, files, parts } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockMembership: vi.fn(),
  mockRepo: { getById: vi.fn(), create: vi.fn(), update: vi.fn() },
  files: { checkUploadedFile: vi.fn(), removeUnusedFiles: vi.fn() },
  parts: {
    createSeriesEvents: vi.fn(),
    insertEventQuestions: vi.fn(),
    syncEventQuestions: vi.fn(),
    insertEventRoles: vi.fn(),
    syncEventRoles: vi.fn(),
    insertEventDocuments: vi.fn(),
    syncEventDocuments: vi.fn(),
  },
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => {
      if (table !== "memberships") throw new Error(`unexpected table: ${table}`)
      return { select: () => ({ eq: () => ({ maybeSingle: mockMembership }) }) }
    },
  })),
}))

vi.mock("@/lib/adapters", () => ({ eventRepo: mockRepo }))
vi.mock("./eventFiles", () => files)
vi.mock("./eventSeries", () => ({ createSeriesEvents: parts.createSeriesEvents }))
vi.mock("./eventQuestions", () => ({
  insertEventQuestions: parts.insertEventQuestions,
  syncEventQuestions: parts.syncEventQuestions,
}))
vi.mock("./eventRoles", () => ({ insertEventRoles: parts.insertEventRoles, syncEventRoles: parts.syncEventRoles }))
vi.mock("./eventDocuments", () => ({
  insertEventDocuments: parts.insertEventDocuments,
  syncEventDocuments: parts.syncEventDocuments,
}))

import { createEvent, updateEvent } from "./manageEvents"

const ORG = "org-1"
const valid = {
  title: "Saturday sorting shift",
  location: "Eastside Community Hub",
  starts_at: "2026-12-05T14:00:00.000Z",
  ends_at: "2026-12-05T17:00:00.000Z",
  capacity: 20,
}
const stored = {
  id: "e1",
  organization_id: ORG,
  status: "draft",
  title: "Saturday sorting shift",
  description: null,
  category: null,
  location: null,
  requirements: null,
  starts_at: "2026-12-05T14:00:00+00:00",
  ends_at: "2026-12-05T17:00:00+00:00",
  capacity: 20,
  registration_deadline: "2026-12-04T14:00:00+00:00",
  registration_count: 3,
  created_at: "2026-11-01T00:00:00+00:00",
  updated_at: "2026-11-01T00:00:00+00:00",
}

function signedInAs(role: string | null) {
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockMembership.mockResolvedValue({ data: role ? { organization_id: ORG, role } : null, error: null })
}

beforeEach(() => {
  vi.clearAllMocks()
  signedInAs("admin")
  files.checkUploadedFile.mockResolvedValue({ ok: true, size: 1234 })
  files.removeUnusedFiles.mockResolvedValue(undefined)
  for (const fn of Object.values(parts)) fn.mockResolvedValue(undefined)
  parts.syncEventQuestions.mockResolvedValue("saved")
})

describe("createEvent", () => {
  it("creates a draft in the caller's organization", async () => {
    mockRepo.create.mockResolvedValue(stored)
    await expect(createEvent(valid)).resolves.toEqual({ ok: true, data: stored })
    expect(mockRepo.create).toHaveBeenCalledWith({
      ...valid,
      description: null,
      category: null,
      requirements: null,
      registration_deadline: null,
      host_name: null,
      additional_directions: null,
      cover_image_path: null,
      waiver_path: null,
      organization_id: ORG,
    })
    expect(parts.insertEventQuestions).not.toHaveBeenCalled()
    expect(parts.createSeriesEvents).not.toHaveBeenCalled()
  })

  it("saves the host, directions, approval and waitlist with the event", async () => {
    mockRepo.create.mockResolvedValue(stored)
    await createEvent({
      ...valid,
      host_name: "City of Mississauga",
      additional_directions: "Side door",
      requires_approval: true,
      waitlist_enabled: true,
    })
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        host_name: "City of Mississauga",
        additional_directions: "Side door",
        requires_approval: true,
        waitlist_enabled: true,
      })
    )
  })

  it("checks a new cover and waiver before saving", async () => {
    mockRepo.create.mockResolvedValue(stored)
    await createEvent({ ...valid, cover_image_path: `${ORG}/c.png`, waiver_path: `${ORG}/w.pdf` })
    expect(files.checkUploadedFile).toHaveBeenCalledWith(expect.anything(), ORG, "cover", `${ORG}/c.png`)
    expect(files.checkUploadedFile).toHaveBeenCalledWith(expect.anything(), ORG, "waiver", `${ORG}/w.pdf`)
    expect(mockRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ cover_image_path: `${ORG}/c.png`, waiver_path: `${ORG}/w.pdf` })
    )
  })

  it("refuses a file that isn't an upload of the caller's", async () => {
    files.checkUploadedFile.mockResolvedValue({ ok: false, message: "Upload the image again." })
    const result = await createEvent({ ...valid, cover_image_path: "other-org/c.png" })
    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { cover_image_path: ["Upload the image again."] } },
    })
    expect(mockRepo.create).not.toHaveBeenCalled()
  })

  it("saves questions, roles and documents once the event exists", async () => {
    mockRepo.create.mockResolvedValue(stored)
    const questions = [{ fieldName: "Shirt size?", fieldType: "select", required: true, options: ["S", "M"] }]
    const roles = [{ name: "Driver", spots: 2 }]
    const result = await createEvent({
      ...valid,
      questions,
      roles,
      documents: [{ title: "Map", path: `${ORG}/map.pdf` }],
    })
    expect(result).toEqual({ ok: true, data: stored })
    expect(parts.insertEventQuestions).toHaveBeenCalledWith(expect.anything(), ORG, ["e1"], [
      { fieldName: "Shirt size?", fieldType: "select", required: true, description: null, options: ["S", "M"] },
    ])
    expect(parts.insertEventRoles).toHaveBeenCalledWith(expect.anything(), ["e1"], [{ name: "Driver", spots: 2 }])
    expect(parts.insertEventDocuments).toHaveBeenCalledWith(expect.anything(), ORG, ["e1"], [
      { title: "Map", path: `${ORG}/map.pdf`, size: 1234 },
    ])
  })

  it("says which parts didn't save when the event did", async () => {
    mockRepo.create.mockResolvedValue(stored)
    parts.insertEventRoles.mockRejectedValue(new Error("boom"))
    vi.spyOn(console, "error").mockImplementation(() => {})
    const result = await createEvent({ ...valid, roles: [{ name: "Driver" }] })
    expect(result).toEqual({ ok: true, data: { ...stored, unsavedParts: ["roles"] } })
  })

  it("makes a series when it repeats, with the parts on every date", async () => {
    const second = { ...stored, id: "e2", series_id: "s1" }
    parts.createSeriesEvents.mockResolvedValue([{ ...stored, series_id: "s1" }, second])
    const result = await createEvent({
      ...valid,
      repeat: { frequency: "weekly", count: 2 },
      roles: [{ name: "Driver" }],
    })
    expect(result).toMatchObject({ ok: true, data: { id: "e1", series_id: "s1" } })
    expect(parts.createSeriesEvents).toHaveBeenCalledWith(
      expect.anything(),
      ORG,
      expect.objectContaining({ title: valid.title, starts_at: valid.starts_at }),
      { frequency: "weekly", count: 2 }
    )
    expect(mockRepo.create).not.toHaveBeenCalled()
    expect(parts.insertEventRoles).toHaveBeenCalledWith(expect.anything(), ["e1", "e2"], [{ name: "Driver", spots: null }])
  })

  it("refuses a series that ends before it starts or runs past 52 events", async () => {
    const early = await createEvent({ ...valid, repeat: { frequency: "daily", untilDate: "2026-12-01" } })
    expect(early).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { repeat: expect.any(Array) } } })
    const long = await createEvent({ ...valid, repeat: { frequency: "daily", untilDate: "2027-06-01" } })
    expect(long).toMatchObject({ ok: false, error: { type: "validation", fieldErrors: { repeat: expect.any(Array) } } })
    expect(parts.createSeriesEvents).not.toHaveBeenCalled()
  })

  it("returns field errors for bad questions and roles", async () => {
    const result = await createEvent({
      ...valid,
      questions: [{ fieldName: "Size", fieldType: "select", required: true }],
      roles: [{ name: "Driver" }, { name: "driver" }],
    })
    expect(result).toMatchObject({
      ok: false,
      error: { type: "validation", fieldErrors: { questions: expect.any(Array), roles: expect.any(Array) } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("ignores an organization_id or status in the input", async () => {
    mockRepo.create.mockResolvedValue(stored)
    await createEvent({ ...valid, organization_id: "other-org", status: "published" })
    const written = mockRepo.create.mock.calls[0][0]
    expect(written.organization_id).toBe(ORG)
    expect(written).not.toHaveProperty("status")
  })

  it("lets managers create events", async () => {
    signedInAs("manager")
    mockRepo.create.mockResolvedValue(stored)
    expect((await createEvent(valid)).ok).toBe(true)
  })

  it("returns field errors before touching the database", async () => {
    const result = await createEvent({ ...valid, ends_at: valid.starts_at, capacity: 0 })
    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: expect.objectContaining({ ends_at: expect.any(Array), capacity: expect.any(Array) }) },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
    expect(mockRepo.create).not.toHaveBeenCalled()
  })

  it("rejects signed-out callers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(createEvent(valid)).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it.each([["volunteer"], [null]])("forbids a %s caller", async (role) => {
    signedInAs(role)
    await expect(createEvent(valid)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockRepo.create).not.toHaveBeenCalled()
  })

  it("maps an RLS rejection to forbidden", async () => {
    mockRepo.create.mockRejectedValue({ code: "42501", message: "new row violates row-level security policy" })
    await expect(createEvent(valid)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
  })

  it("passes other database errors through as backend errors", async () => {
    mockRepo.create.mockRejectedValue({ code: "XX000", message: "boom" })
    await expect(createEvent(valid)).resolves.toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })
})

describe("updateEvent", () => {
  beforeEach(() => {
    mockRepo.getById.mockResolvedValue(stored)
  })

  it("writes only the fields given", async () => {
    mockRepo.update.mockResolvedValue({ ...stored, title: "New title" })
    const result = await updateEvent("e1", { title: "New title" })
    expect(result).toEqual({ ok: true, data: { ...stored, title: "New title" } })
    expect(mockRepo.update).toHaveBeenCalledWith("e1", { title: "New title" })
  })

  it("clears an optional field with null", async () => {
    mockRepo.update.mockResolvedValue({ ...stored, capacity: null })
    await updateEvent("e1", { capacity: null })
    expect(mockRepo.update).toHaveBeenCalledWith("e1", { capacity: null })
  })

  it("checks a moved start against the stored end", async () => {
    const result = await updateEvent("e1", { starts_at: "2026-12-05T18:00:00.000Z" })
    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { ends_at: ["End must be after the start"] } },
    })
    expect(mockRepo.update).not.toHaveBeenCalled()
  })

  it("checks a moved start against the stored deadline", async () => {
    const result = await updateEvent("e1", {
      starts_at: "2026-12-03T14:00:00.000Z",
      ends_at: "2026-12-03T17:00:00.000Z",
    })
    expect(result).toMatchObject({ ok: false, error: { fieldErrors: { registration_deadline: expect.any(Array) } } })
  })

  it("refuses a capacity below the volunteers already registered", async () => {
    mockRepo.getById.mockResolvedValue({ ...stored, capacity: 20, registration_count: 12 })
    const result = await updateEvent("e1", { title: "Renamed", capacity: 5 })
    expect(result).toEqual({
      ok: false,
      error: {
        type: "validation",
        fieldErrors: {
          capacity: ["12 volunteers are already registered. Choose 12 or more, or cancel sign-ups first."],
        },
      },
    })
    expect(mockRepo.update).not.toHaveBeenCalled()
  })

  it("accepts a capacity equal to the registered count, no limit, or an unchanged limit already under it", async () => {
    mockRepo.update.mockImplementation(async (_id: string, changes: object) => ({ ...stored, ...changes }))
    mockRepo.getById.mockResolvedValue({ ...stored, capacity: 20, registration_count: 12 })
    expect((await updateEvent("e1", { capacity: 12 })).ok).toBe(true)
    expect((await updateEvent("e1", { capacity: null })).ok).toBe(true)
    // Staff accepted people past the limit earlier: other edits still save.
    mockRepo.getById.mockResolvedValue({ ...stored, capacity: 1, registration_count: 2 })
    expect((await updateEvent("e1", { title: "Renamed", capacity: 1 })).ok).toBe(true)
    expect(mockRepo.update).toHaveBeenCalledTimes(3)
  })

  it("says how many are registered now when the database refuses a lower capacity (someone signed up meanwhile)", async () => {
    mockRepo.getById
      .mockResolvedValueOnce({ ...stored, capacity: 20, registration_count: 4 })
      .mockResolvedValueOnce({ ...stored, capacity: 20, registration_count: 6 })
    mockRepo.update.mockRejectedValue({ code: "23514", message: "Capacity can't be lower than the 6 volunteers already registered" })

    await expect(updateEvent("e1", { title: "Renamed", capacity: 5 })).resolves.toEqual({
      ok: false,
      error: {
        type: "validation",
        fieldErrors: { capacity: ["6 volunteers are already registered. Choose 6 or more, or cancel sign-ups first."] },
      },
    })
  })

  it("keeps other check violations, and a refusal it can't explain, as a backend error", async () => {
    mockRepo.getById.mockResolvedValue({ ...stored, capacity: 20, registration_count: 4 })
    mockRepo.update.mockRejectedValue({ code: "23514", message: "new row violates check constraint" })
    // No capacity in the save: the refusal is about something else.
    await expect(updateEvent("e1", { title: "Renamed" })).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
    // The capacity fits the count read again: not the capacity rule either.
    await expect(updateEvent("e1", { capacity: 10 })).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
    // The count can't be read again.
    mockRepo.getById.mockResolvedValueOnce({ ...stored, capacity: 20, registration_count: 4 }).mockRejectedValueOnce(new Error("down"))
    await expect(updateEvent("e1", { capacity: 5 })).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
  })

  it("allows moving the start once the deadline is cleared in the same edit", async () => {
    const changes = { starts_at: "2026-12-03T14:00:00.000Z", ends_at: "2026-12-03T17:00:00.000Z", registration_deadline: null }
    mockRepo.update.mockResolvedValue({ ...stored, ...changes })
    expect((await updateEvent("e1", changes)).ok).toBe(true)
    expect(mockRepo.update).toHaveBeenCalledWith("e1", changes)
  })

  it("reports an event it can't see (another organization's) as not found", async () => {
    mockRepo.getById.mockResolvedValue(null)
    await expect(updateEvent("e1", { title: "x" })).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockRepo.update).not.toHaveBeenCalled()
  })

  it("does not write when nothing changed", async () => {
    await expect(updateEvent("e1", {})).resolves.toEqual({ ok: true, data: stored })
    expect(mockRepo.update).not.toHaveBeenCalled()
  })

  it("ignores a status in the input", async () => {
    mockRepo.update.mockResolvedValue(stored)
    await updateEvent("e1", { title: "x", status: "published" })
    expect(mockRepo.update).toHaveBeenCalledWith("e1", { title: "x" })
  })

  it("forbids non-staff before reading the event", async () => {
    signedInAs("volunteer")
    await expect(updateEvent("e1", { title: "x" })).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockRepo.getById).not.toHaveBeenCalled()
  })

  it("maps an RLS rejection on write to forbidden", async () => {
    mockRepo.update.mockRejectedValue({ code: "42501", message: "denied" })
    await expect(updateEvent("e1", { title: "x" })).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
  })

  it("replaces the lists it is given and leaves the others", async () => {
    const roles = [{ id: "11111111-1111-4111-8111-111111111111", name: "Driver", spots: 3 }]
    await expect(updateEvent("e1", { roles })).resolves.toEqual({ ok: true, data: stored })
    expect(parts.syncEventRoles).toHaveBeenCalledWith(expect.anything(), "e1", roles)
    expect(parts.syncEventQuestions).not.toHaveBeenCalled()
    expect(parts.syncEventDocuments).not.toHaveBeenCalled()
  })

  it("syncs documents with the new uploads checked", async () => {
    const documents = [
      { id: "11111111-1111-4111-8111-111111111111", title: "Old" },
      { title: "New", path: `${ORG}/new.pdf` },
    ]
    await updateEvent("e1", { documents })
    expect(parts.syncEventDocuments).toHaveBeenCalledWith(
      expect.anything(),
      ORG,
      "e1",
      documents,
      [{ title: "New", path: `${ORG}/new.pdf`, size: 1234 }]
    )
  })

  it("reports questions changed by someone else as unsaved", async () => {
    parts.syncEventQuestions.mockResolvedValue("stale")
    const result = await updateEvent("e1", { questions: [] })
    expect(result).toEqual({ ok: true, data: { ...stored, unsavedParts: ["questions"] } })
  })

  it("removes the replaced cover once the event no longer uses it", async () => {
    mockRepo.getById.mockResolvedValue({ ...stored, cover_image_path: `${ORG}/old.png` })
    mockRepo.update.mockResolvedValue({ ...stored, cover_image_path: `${ORG}/new.png` })
    await updateEvent("e1", { cover_image_path: `${ORG}/new.png` })
    expect(files.checkUploadedFile).toHaveBeenCalledWith(expect.anything(), ORG, "cover", `${ORG}/new.png`)
    expect(files.removeUnusedFiles).toHaveBeenCalledWith(expect.anything(), "cover", [`${ORG}/old.png`])
  })

  it("doesn't check a file the event already has", async () => {
    mockRepo.getById.mockResolvedValue({ ...stored, waiver_path: `${ORG}/w.pdf` })
    mockRepo.update.mockResolvedValue({ ...stored, waiver_path: `${ORG}/w.pdf`, title: "x" })
    await updateEvent("e1", { title: "x", waiver_path: `${ORG}/w.pdf` })
    expect(files.checkUploadedFile).not.toHaveBeenCalled()
    expect(files.removeUnusedFiles).not.toHaveBeenCalled()
  })
})
