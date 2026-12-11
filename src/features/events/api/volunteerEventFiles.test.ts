import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { db, mockGetUser, storage } = vi.hoisted(() => ({
  db: { current: null as ReturnType<typeof import("@/test/supabaseQueryMock").createQueryMock> | null },
  mockGetUser: vi.fn(),
  storage: {
    from: vi.fn(),
    createSignedUploadUrl: vi.fn(),
    createSignedUrl: vi.fn(),
  },
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.current!.from(table),
    storage: { from: storage.from },
  })),
}))

import { getVolunteerEventDocumentUrl, getVolunteerWaiverUrl, prepareRegistrationUpload } from "./volunteerEventFiles"

const EVENT_ID = "6f1c2c1e-2a4b-4c55-9a1d-1f0e8b7c6d5a"
const DOCUMENT_ID = "0b6d1a52-6a0c-4c8c-9f43-55a1d1c3e9a1"
const ok = (data: unknown) => ({ data, error: null })

beforeEach(() => {
  vi.clearAllMocks()
  db.current = createQueryMock()
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  storage.from.mockReturnValue(storage)
  storage.createSignedUploadUrl.mockResolvedValue({ data: { token: "token-1" }, error: null })
  storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://storage.example/signed" }, error: null })
})

describe("prepareRegistrationUpload", () => {
  it("checks the type and size before anything else", async () => {
    const result = await prepareRegistrationUpload({ kind: "answer", type: "text/html", size: 10 })

    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { type: ["Attach a PDF or an image (JPG, PNG or WebP)."] } },
    })
    await expect(prepareRegistrationUpload({ kind: "answer", type: "image/png", size: 6 * 1024 * 1024 })).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { size: ["Attach a file of 5 MB or less."] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("signs an upload to a name it picks in the volunteer's own folder", async () => {
    db.current!.respond("volunteers.select", ok({ id: "volunteer-1" }))

    const result = await prepareRegistrationUpload({ kind: "waiver", type: "application/pdf", size: 1000 })

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.bucket).toBe("signed-waivers")
    expect(result.data.token).toBe("token-1")
    expect(result.data.path).toMatch(/^volunteer-1\/[0-9a-f-]{36}\.pdf$/)
    expect(storage.from).toHaveBeenCalledWith("signed-waivers")
    expect(storage.createSignedUploadUrl).toHaveBeenCalledWith(result.data.path)
  })

  it("needs a signed-in volunteer", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(prepareRegistrationUpload({ kind: "answer", type: "image/png", size: 10 })).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })

    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
    db.current!.respond("volunteers.select", ok(null))
    await expect(prepareRegistrationUpload({ kind: "answer", type: "image/png", size: 10 })).resolves.toEqual({
      ok: false,
      error: { type: "no-profile" },
    })
  })
})

describe("getVolunteerWaiverUrl", () => {
  it("links the event's own waiver as a download", async () => {
    db.current!.respond("events.select", ok({ organization_id: "org-1", waiver_path: "org-1/event.pdf" }))

    await expect(getVolunteerWaiverUrl(EVENT_ID)).resolves.toEqual({ ok: true, data: "https://storage.example/signed" })
    expect(storage.from).toHaveBeenCalledWith("waivers")
    expect(storage.createSignedUrl).toHaveBeenCalledWith("org-1/event.pdf", 60, { download: "Waiver.pdf" })
    expect(db.current!.find("organizations.select")).toHaveLength(0)
  })

  it("falls back to the organization's waiver", async () => {
    db.current!.respond("events.select", ok({ organization_id: "org-1", waiver_path: null }))
    db.current!.respond("organizations.select", ok({ waiver_path: "org-1/org.pdf" }))

    await expect(getVolunteerWaiverUrl(EVENT_ID)).resolves.toMatchObject({ ok: true })
    expect(argsOf(db.current!.find("organizations.select")[0], "eq")).toEqual(["id", "org-1"])
    expect(storage.createSignedUrl).toHaveBeenCalledWith("org-1/org.pdf", 60, { download: "Waiver.pdf" })
  })

  it("is not-found with no waiver, a hidden event, or a malformed id", async () => {
    await expect(getVolunteerWaiverUrl("nope")).resolves.toEqual({ ok: false, error: { type: "not-found" } })

    db.current!.respond("events.select", ok(null))
    await expect(getVolunteerWaiverUrl(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "not-found" } })

    db.current!.respond("events.select", ok({ organization_id: "org-1", waiver_path: null }))
    db.current!.respond("organizations.select", ok({ waiver_path: null }))
    await expect(getVolunteerWaiverUrl(EVENT_ID)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })
})

describe("getVolunteerEventDocumentUrl", () => {
  it("links a document the caller can read, by its stored path only", async () => {
    db.current!.respond("event_documents.select", ok({ storage_path: "org-1/doc.pdf" }))

    await expect(getVolunteerEventDocumentUrl(EVENT_ID, DOCUMENT_ID)).resolves.toEqual({
      ok: true,
      data: "https://storage.example/signed",
    })
    const query = db.current!.find("event_documents.select")[0]
    expect(query.chain.filter(([method]) => method === "eq").map(([, args]) => args)).toEqual([
      ["id", DOCUMENT_ID],
      ["event_id", EVENT_ID],
    ])
    expect(storage.from).toHaveBeenCalledWith("event-documents")
    expect(storage.createSignedUrl).toHaveBeenCalledWith("org-1/doc.pdf", 60, undefined)
  })

  it("is not-found when the policy hides the document", async () => {
    db.current!.respond("event_documents.select", ok(null))

    await expect(getVolunteerEventDocumentUrl(EVENT_ID, DOCUMENT_ID)).resolves.toEqual({
      ok: false,
      error: { type: "not-found" },
    })
    expect(storage.createSignedUrl).not.toHaveBeenCalled()
  })
})
