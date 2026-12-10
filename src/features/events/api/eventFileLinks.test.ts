import { beforeEach, describe, expect, it, vi } from "vitest"

import { createQueryMock } from "@/test/supabaseQueryMock"

const mockGetUser = vi.fn()
const mockGetUserRole = vi.fn()
const mockSignedUrl = vi.fn()
const mockBucket = vi.fn()
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.from(table),
    storage: {
      from: (bucket: string) => {
        mockBucket(bucket)
        return { createSignedUrl: (...args: unknown[]) => mockSignedUrl(...args) }
      },
    },
  })),
}))
vi.mock("@/features/auth", () => ({ getUserRole: (...args: unknown[]) => mockGetUserRole(...args) }))

import { getEventDocumentUrl, getEventWaiverUrl, getRegistrationFileUrl } from "./eventFileLinks"

const EVENT_ID = "40000000-0000-4000-8000-0000000000a1"
const DOC_ID = "80000000-0000-4000-8000-0000000000e1"
const REG_ID = "50000000-0000-4000-8000-000000000001"
const QUESTION_ID = "90000000-0000-4000-8000-0000000000f1"
const ok = (data: unknown) => ({ data, error: null })

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue("manager")
  mockSignedUrl.mockResolvedValue({ data: { signedUrl: "https://files.example/signed" }, error: null })
})

describe("getEventDocumentUrl", () => {
  it("signs a short-lived link to the event's document", async () => {
    db.respond("event_documents.select", ok({ storage_path: "org-1/doc.pdf" }))
    expect(await getEventDocumentUrl(EVENT_ID, DOC_ID)).toEqual({ ok: true, data: "https://files.example/signed" })
    expect(mockBucket).toHaveBeenCalledWith("event-documents")
    expect(mockSignedUrl).toHaveBeenCalledWith("org-1/doc.pdf", 60, undefined)
    expect(db.find("event_documents.select")[0].chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
  })

  it("says not found for a malformed id, a document of another event, or a file storage won't sign", async () => {
    expect(await getEventDocumentUrl(EVENT_ID, "nope")).toEqual({ ok: false, error: { type: "not-found" } })
    db.respond("event_documents.select", ok(null))
    expect(await getEventDocumentUrl(EVENT_ID, DOC_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    db.respond("event_documents.select", ok({ storage_path: "org-1/doc.pdf" }))
    mockSignedUrl.mockResolvedValue({ data: null, error: { message: "Object not found" } })
    expect(await getEventDocumentUrl(EVENT_ID, DOC_ID)).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("is staff-only", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    expect(await getEventDocumentUrl(EVENT_ID, DOC_ID)).toEqual({ ok: false, error: { type: "forbidden" } })
    mockGetUser.mockResolvedValue({ data: { user: null } })
    expect(await getEventDocumentUrl(EVENT_ID, DOC_ID)).toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(db.queries).toHaveLength(0)
  })
})

describe("getEventWaiverUrl", () => {
  it("signs the event's blank waiver, or says there is none", async () => {
    db.respond("events.select", ok({ waiver_path: "org-1/waiver.pdf" }), ok({ waiver_path: null }))
    expect(await getEventWaiverUrl(EVENT_ID)).toEqual({ ok: true, data: "https://files.example/signed" })
    expect(mockBucket).toHaveBeenCalledWith("waivers")
    expect(await getEventWaiverUrl(EVENT_ID)).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("hides database errors", async () => {
    db.respond("events.select", { data: null, error: { code: "XX000", message: "boom" } })
    expect(await getEventWaiverUrl(EVENT_ID)).toMatchObject({ ok: false, error: { type: "backend" } })
  })
})

describe("getRegistrationFileUrl", () => {
  const asked = [{ id: QUESTION_ID, field_name: "Police check", field_type: "file" }]

  it("signs a download of the file the sign-up itself names", async () => {
    db.respond("registrations.select", ok({ questions: asked, custom_responses: { [QUESTION_ID]: "v1/check.pdf" } }))
    expect(await getRegistrationFileUrl(EVENT_ID, REG_ID, QUESTION_ID)).toEqual({
      ok: true,
      data: "https://files.example/signed",
    })
    expect(mockBucket).toHaveBeenCalledWith("registration-files")
    expect(mockSignedUrl).toHaveBeenCalledWith("v1/check.pdf", 60, { download: true })
    const [read] = db.find("registrations.select")
    expect(read.chain).toContainEqual(["eq", ["event_id", EVENT_ID]])
  })

  it("refuses an answer that isn't a file question or has no upload", async () => {
    db.respond(
      "registrations.select",
      ok({ questions: [{ ...asked[0], field_type: "text" }], custom_responses: { [QUESTION_ID]: "v1/check.pdf" } }),
      ok({ questions: asked, custom_responses: {} }),
      ok(null)
    )
    expect(await getRegistrationFileUrl(EVENT_ID, REG_ID, QUESTION_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    expect(await getRegistrationFileUrl(EVENT_ID, REG_ID, QUESTION_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    expect(await getRegistrationFileUrl(EVENT_ID, REG_ID, QUESTION_ID)).toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockSignedUrl).not.toHaveBeenCalled()
  })

  it("rejects malformed ids without reading", async () => {
    expect(await getRegistrationFileUrl(EVENT_ID, REG_ID, "q1")).toEqual({ ok: false, error: { type: "not-found" } })
    expect(db.queries).toHaveLength(0)
  })
})
