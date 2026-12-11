import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockStaff, storage, tables } = vi.hoisted(() => ({
  mockStaff: vi.fn(),
  storage: { createSignedUploadUrl: vi.fn(), list: vi.fn(), remove: vi.fn(), from: vi.fn() },
  tables: { select: vi.fn(), in: vi.fn(), from: vi.fn() },
}))

vi.mock("@/lib/staff-session", () => ({ requireStaffMembership: mockStaff }))

import { checkUploadedFile, discardEventFile, isOwnUploadPath, prepareEventFileUpload, removeUnusedFiles } from "./eventFiles"

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
const NAME = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.png"
const PATH = `${ORG}/${NAME}`

const supabase = {
  storage: { from: storage.from },
  from: tables.from,
} as never

beforeEach(() => {
  vi.clearAllMocks()
  storage.from.mockReturnValue(storage)
  tables.from.mockReturnValue(tables)
  tables.select.mockReturnValue(tables)
  tables.in.mockResolvedValue({ data: [], error: null })
  storage.remove.mockResolvedValue({ data: [], error: null })
  mockStaff.mockResolvedValue({ ok: true, data: { supabase, userId: "u1", organizationId: ORG } })
})

describe("isOwnUploadPath", () => {
  it("accepts only a generated name directly in the organization's folder", () => {
    expect(isOwnUploadPath(ORG, PATH)).toBe(true)
    expect(isOwnUploadPath(ORG, `other-org/${NAME}`)).toBe(false)
    expect(isOwnUploadPath(ORG, `${ORG}/nested/${NAME}`)).toBe(false)
    expect(isOwnUploadPath(ORG, `${ORG}/my-photo.png`)).toBe(false)
    expect(isOwnUploadPath(ORG, `${ORG}/../${NAME}`)).toBe(false)
  })
})

describe("prepareEventFileUpload", () => {
  it("signs an upload to a path the server picks in the caller's organization", async () => {
    storage.createSignedUploadUrl.mockImplementation(async (path: string) => ({ data: { path, token: "t1" }, error: null }))
    const result = await prepareEventFileUpload("cover", { name: "../../evil.png", type: "image/png", size: 2000 })
    expect(result).toMatchObject({ ok: true, data: { kind: "cover", bucket: "event-covers", token: "t1" } })
    expect(storage.from).toHaveBeenCalledWith("event-covers")
    const path = (result as { data: { path: string } }).data.path
    expect(isOwnUploadPath(ORG, path)).toBe(true)
    expect(path.endsWith(".png")).toBe(true)
  })

  it("uses each kind's bucket", async () => {
    storage.createSignedUploadUrl.mockImplementation(async (path: string) => ({ data: { path, token: "t" }, error: null }))
    await prepareEventFileUpload("waiver", { name: "w.pdf", type: "application/pdf", size: 10 })
    await prepareEventFileUpload("document", { name: "d.pdf", type: "application/pdf", size: 10 })
    expect(storage.from).toHaveBeenNthCalledWith(1, "waivers")
    expect(storage.from).toHaveBeenNthCalledWith(2, "event-documents")
  })

  it("refuses the wrong type or size before checking the caller", async () => {
    await expect(prepareEventFileUpload("cover", { name: "a.gif", type: "image/gif", size: 10 })).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { file: ["Choose a JPEG, PNG or WebP image of 5 MB or less."] } },
    })
    await expect(
      prepareEventFileUpload("waiver", { name: "a.pdf", type: "application/pdf", size: 6 * 1024 * 1024 })
    ).resolves.toMatchObject({ ok: false, error: { type: "validation" } })
    await expect(prepareEventFileUpload("avatar", { name: "a.png", type: "image/png", size: 10 })).resolves.toMatchObject({
      ok: false,
      error: { type: "validation" },
    })
    expect(mockStaff).not.toHaveBeenCalled()
  })

  it("passes on a caller who isn't staff", async () => {
    mockStaff.mockResolvedValue({ ok: false, error: { type: "forbidden" } })
    await expect(
      prepareEventFileUpload("cover", { name: "a.png", type: "image/png", size: 10 })
    ).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled()
  })

  it("reports a storage failure as a backend error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    storage.createSignedUploadUrl.mockResolvedValue({ data: null, error: { message: "down" } })
    await expect(
      prepareEventFileUpload("cover", { name: "a.png", type: "image/png", size: 10 })
    ).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
  })
})

describe("checkUploadedFile", () => {
  it("returns the stored file's size when it is an allowed upload", async () => {
    storage.list.mockResolvedValue({ data: [{ name: NAME, metadata: { size: 4000, mimetype: "image/png" } }], error: null })
    await expect(checkUploadedFile(supabase, ORG, "cover", PATH)).resolves.toEqual({ ok: true, size: 4000 })
    expect(storage.list).toHaveBeenCalledWith(ORG, { search: NAME, limit: 10 })
  })

  it("refuses a path outside the caller's uploads without looking it up", async () => {
    await expect(checkUploadedFile(supabase, ORG, "cover", `other/${NAME}`)).resolves.toEqual({
      ok: false,
      message: "Upload the file again.",
    })
    expect(storage.list).not.toHaveBeenCalled()
  })

  it("refuses an upload that isn't there or isn't what it should be", async () => {
    storage.list.mockResolvedValue({ data: [], error: null })
    await expect(checkUploadedFile(supabase, ORG, "cover", PATH)).resolves.toMatchObject({ ok: false })
    storage.list.mockResolvedValue({
      data: [{ name: NAME, metadata: { size: 4000, mimetype: "application/pdf" } }],
      error: null,
    })
    await expect(checkUploadedFile(supabase, ORG, "cover", PATH)).resolves.toEqual({
      ok: false,
      message: "Choose a JPEG, PNG or WebP image of 5 MB or less.",
    })
  })
})

describe("removeUnusedFiles", () => {
  it("removes only the files no event still uses", async () => {
    tables.in.mockResolvedValue({ data: [{ cover_image_path: PATH }], error: null })
    await removeUnusedFiles(supabase, "cover", [PATH, `${ORG}/old.png`, `${ORG}/old.png`])
    expect(tables.from).toHaveBeenCalledWith("events")
    expect(tables.select).toHaveBeenCalledWith("cover_image_path")
    expect(storage.from).toHaveBeenCalledWith("event-covers")
    expect(storage.remove).toHaveBeenCalledWith([`${ORG}/old.png`])
  })

  it("checks documents against event_documents", async () => {
    await removeUnusedFiles(supabase, "document", [PATH])
    expect(tables.from).toHaveBeenCalledWith("event_documents")
    expect(storage.remove).toHaveBeenCalledWith([PATH])
  })

  it("logs a failure instead of throwing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    tables.in.mockResolvedValue({ data: null, error: { message: "down" } })
    await expect(removeUnusedFiles(supabase, "waiver", [PATH])).resolves.toBeUndefined()
    expect(storage.remove).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalled()
  })
})

describe("discardEventFile", () => {
  it("removes the caller's own unused upload", async () => {
    await expect(discardEventFile("cover", PATH)).resolves.toEqual({ ok: true, data: { path: PATH } })
    expect(storage.remove).toHaveBeenCalledWith([PATH])
  })

  it("won't touch another organization's file", async () => {
    await expect(discardEventFile("cover", `other/${NAME}`)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(storage.remove).not.toHaveBeenCalled()
  })

  it("checks the caller is staff", async () => {
    mockStaff.mockResolvedValue({ ok: false, error: { type: "unauthenticated" } })
    await expect(discardEventFile("cover", PATH)).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })
})
