import { beforeEach, describe, expect, it, vi } from "vitest"

import { createQueryMock } from "@/test/supabaseQueryMock"

const { mockGetUser, mockGetUserRole, mockSignedUrl, buckets } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockGetUserRole: vi.fn(),
  mockSignedUrl: vi.fn(),
  buckets: [] as string[],
}))
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.from(table),
    storage: {
      from: (bucket: string) => {
        buckets.push(bucket)
        return { createSignedUrl: mockSignedUrl }
      },
    },
  })),
}))
vi.mock("@/lib/user-role", () => ({ getUserRole: mockGetUserRole }))

import { getSignedWaiverUrl, resumeFileOf } from "./applicantDocuments"

const VOLUNTEER = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"
const WAIVER = "7f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  buckets.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockGetUserRole.mockResolvedValue("manager")
})

describe("getSignedWaiverUrl", () => {
  it("makes a one-minute link to the volunteer's signed waiver, for staff", async () => {
    db.respond("signed_waivers.select", { data: { storage_path: `${VOLUNTEER}/w.pdf` }, error: null })
    mockSignedUrl.mockResolvedValue({ data: { signedUrl: "https://storage/signed" }, error: null })

    await expect(getSignedWaiverUrl(VOLUNTEER, WAIVER)).resolves.toEqual({ ok: true, data: "https://storage/signed" })
    const query = db.find("signed_waivers.select")[0]
    expect(query.chain).toContainEqual(["eq", ["id", WAIVER]])
    // The waiver must be this volunteer's, not just any the caller can see.
    expect(query.chain).toContainEqual(["eq", ["volunteer_id", VOLUNTEER]])
    expect(buckets).toEqual(["signed-waivers"])
    expect(mockSignedUrl).toHaveBeenCalledWith(`${VOLUNTEER}/w.pdf`, 60)
  })

  it("refuses a volunteer before querying", async () => {
    mockGetUserRole.mockResolvedValue("volunteer")
    await expect(getSignedWaiverUrl(VOLUNTEER, WAIVER)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(db.queries).toHaveLength(0)
  })

  it("reads a malformed id, a hidden row or a missing file as not found", async () => {
    await expect(getSignedWaiverUrl("nope", WAIVER)).resolves.toEqual({ ok: false, error: { type: "not-found" } })

    db.respond("signed_waivers.select", { data: null, error: null })
    await expect(getSignedWaiverUrl(VOLUNTEER, WAIVER)).resolves.toEqual({ ok: false, error: { type: "not-found" } })

    db.respond("signed_waivers.select", { data: { storage_path: `${VOLUNTEER}/w.pdf` }, error: null })
    mockSignedUrl.mockResolvedValue({ data: null, error: { message: "Object not found" } })
    await expect(getSignedWaiverUrl(VOLUNTEER, WAIVER)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })
})

describe("resumeFileOf", () => {
  it("is the resume's own name and size, or null when the name wasn't kept", () => {
    expect(resumeFileOf({ resume_file_name: "cv.pdf", resume_file_size: 10 })).toEqual({ name: "cv.pdf", size: 10 })
    expect(resumeFileOf({ resume_file_name: null, resume_file_size: 10 })).toBeNull()
  })
})
