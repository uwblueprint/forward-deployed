import { beforeEach, describe, expect, it, vi } from "vitest"

import { argsOf, createQueryMock } from "@/test/supabaseQueryMock"

const { mockGetUser, storage, bucketsUsed } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  storage: {
    createSignedUploadUrl: vi.fn(),
    list: vi.fn(),
    remove: vi.fn(),
    createSignedUrl: vi.fn(),
  },
  bucketsUsed: [] as string[],
}))
const db = createQueryMock()

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => db.from(table),
    storage: {
      from: (bucket: string) => {
        bucketsUsed.push(bucket)
        return storage
      },
    },
  })),
}))

import {
  getOrganizationWaiverUrl,
  prepareOrganizationFileUpload,
  removeOrganizationFile,
  saveOrganizationFile,
} from "./organizationFiles"

const ORG = "a1b2c3d4-0000-4000-8000-000000000001"
const NEW_PATH = `${ORG}/11111111-1111-4111-8111-111111111111.pdf`
const OLD_PATH = `${ORG}/22222222-2222-4222-8222-222222222222.pdf`

function signedInAs(role: string | null) {
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  db.respond("memberships.select", { data: role ? { organization_id: ORG, role } : null, error: null })
}

function stored(name: string, size: number, mimetype: string) {
  storage.list.mockResolvedValue({ data: [{ name, metadata: { size, mimetype } }], error: null })
}

beforeEach(() => {
  vi.clearAllMocks()
  db.reset()
  bucketsUsed.length = 0
  storage.createSignedUploadUrl.mockResolvedValue({ data: { token: "token-1" }, error: null })
  storage.remove.mockResolvedValue({ data: [], error: null })
})

describe("prepareOrganizationFileUpload", () => {
  it("signs an upload to a new name in the organization's folder", async () => {
    signedInAs("admin")

    const result = await prepareOrganizationFileUpload({ kind: "waiver", contentType: "application/pdf", size: 2048 })

    expect(result).toMatchObject({ ok: true, data: { token: "token-1" } })
    const path = result.ok ? result.data.path : ""
    expect(path).toMatch(new RegExp(`^${ORG}/[0-9a-f-]{36}\\.pdf$`))
    expect(storage.createSignedUploadUrl).toHaveBeenCalledWith(path)
    expect(bucketsUsed).toEqual(["waivers"])
  })

  it.each([
    ["a waiver that isn't a PDF", { kind: "waiver", contentType: "image/png", size: 10 }, "Choose a PDF"],
    ["an image over 5 MB", { kind: "onboarding-image", contentType: "image/png", size: 5 * 1024 * 1024 + 1 }, "Choose an image of 5 MB or less"],
    ["an empty file", { kind: "onboarding-image", contentType: "image/png", size: 0 }, "That file is empty"],
    ["an unknown kind", { kind: "logo", contentType: "image/png", size: 10 }, "Choose a file"],
  ])("refuses %s before asking anyone", async (_, input, message) => {
    await expect(prepareOrganizationFileUpload(input)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { file: [message] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("refuses a manager", async () => {
    signedInAs("manager")

    await expect(prepareOrganizationFileUpload({ kind: "waiver", contentType: "application/pdf", size: 10 })).resolves.toEqual({
      ok: false,
      error: { type: "not-allowed" },
    })
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled()
  })
})

describe("saveOrganizationFile", () => {
  it("points the organization at the checked file and removes the one it replaces", async () => {
    signedInAs("admin")
    stored(NEW_PATH.split("/")[1], 2048, "application/pdf")
    db.respond("organizations.select", { data: { onboarding_image_path: null, waiver_path: OLD_PATH }, error: null })
    db.respond("organizations.update", { data: { id: ORG }, error: null })

    const result = await saveOrganizationFile("waiver", NEW_PATH)

    expect(result).toEqual({ ok: true, data: { kind: "waiver", path: NEW_PATH, url: null } })
    expect(argsOf(db.find("organizations.update")[0], "update")).toEqual([{ waiver_path: NEW_PATH }])
    expect(storage.list).toHaveBeenCalledWith(ORG, expect.objectContaining({ search: NEW_PATH.split("/")[1] }))
    expect(storage.remove).toHaveBeenCalledWith([OLD_PATH])
  })

  it.each([
    ["another organization's folder", `b1b2c3d4-0000-4000-8000-000000000009/11111111-1111-4111-8111-111111111111.pdf`],
    ["a name we didn't make", `${ORG}/my waiver.pdf`],
    ["a path into a subfolder", `${ORG}/x/11111111-1111-4111-8111-111111111111.pdf`],
  ])("refuses %s", async (_, path) => {
    signedInAs("admin")

    await expect(saveOrganizationFile("waiver", path)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { file: ["Upload the file again"] } },
    })
    expect(db.find("organizations.update")).toHaveLength(0)
  })

  it("refuses an upload that never arrived", async () => {
    signedInAs("admin")
    storage.list.mockResolvedValue({ data: [], error: null })

    await expect(saveOrganizationFile("waiver", NEW_PATH)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { file: ["The upload didn't finish. Try again."] } },
    })
  })

  it("removes and refuses a stored file of the wrong type, whatever the browser said", async () => {
    signedInAs("admin")
    stored(NEW_PATH.split("/")[1], 2048, "text/html")

    await expect(saveOrganizationFile("waiver", NEW_PATH)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { file: ["Choose a PDF"] } },
    })
    expect(storage.remove).toHaveBeenCalledWith([NEW_PATH])
    expect(db.find("organizations.update")).toHaveLength(0)
  })
})

describe("removeOrganizationFile", () => {
  it("clears the onboarding image and removes its file", async () => {
    signedInAs("admin")
    const image = `${ORG}/33333333-3333-4333-8333-333333333333.jpg`
    db.respond("organizations.select", { data: { onboarding_image_path: image, waiver_path: null }, error: null })
    db.respond("organizations.update", { data: null, error: null })

    await expect(removeOrganizationFile("onboarding-image")).resolves.toEqual({ ok: true, data: { kind: "onboarding-image" } })
    expect(argsOf(db.find("organizations.update")[0], "update")).toEqual([{ onboarding_image_path: null }])
    expect(bucketsUsed).toContain("org-assets")
    expect(storage.remove).toHaveBeenCalledWith([image])
  })

  it("refuses a volunteer", async () => {
    signedInAs("volunteer")
    await expect(removeOrganizationFile("waiver")).resolves.toEqual({ ok: false, error: { type: "not-allowed" } })
  })
})

describe("getOrganizationWaiverUrl", () => {
  it("makes a short-lived download link to the organization's waiver, for any member", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
    db.respond("memberships.select", { data: { organization: { waiver_path: OLD_PATH } }, error: null })
    storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://storage/signed" }, error: null })

    await expect(getOrganizationWaiverUrl()).resolves.toEqual({ ok: true, data: "https://storage/signed" })
    expect(storage.createSignedUrl).toHaveBeenCalledWith(OLD_PATH, 60, { download: "waiver.pdf" })
    expect(bucketsUsed).toEqual(["waivers"])
  })

  it("is not found when the organization has no waiver", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
    db.respond("memberships.select", { data: { organization: { waiver_path: null } }, error: null })

    await expect(getOrganizationWaiverUrl()).resolves.toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("needs a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(getOrganizationWaiverUrl()).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })
})
