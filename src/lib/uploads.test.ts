import { describe, expect, it, vi } from "vitest"

import { isUploadPath, prepareSignedUpload, storedFile, uploadPath } from "./uploads"

const NAME = "11111111-1111-4111-8111-111111111111"

describe("uploadPath", () => {
  it("names the file itself, with the extension of the checked type", () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValueOnce(NAME)
    expect(uploadPath("org-1", "image/png")).toBe(`org-1/${NAME}.png`)
  })
})

describe("isUploadPath", () => {
  it.each([
    [`org-1/${NAME}.pdf`, true],
    [`org-2/${NAME}.pdf`, false],
    [`org-1/x/${NAME}.pdf`, false],
    ["org-1/../org-2/file.pdf", false],
    ["org-1/my file.pdf", false],
    [`org-1/${NAME}`, false],
    [42, false],
  ])("%s is %s", (path, expected) => {
    expect(isUploadPath(path, "org-1")).toBe(expected)
  })
})

describe("prepareSignedUpload", () => {
  it("signs an upload to a new path in the folder, or says it couldn't", async () => {
    const createSignedUploadUrl = vi.fn().mockResolvedValue({ data: { token: "t" }, error: null })
    const supabase = { storage: { from: vi.fn(() => ({ createSignedUploadUrl })) } }

    const slot = await prepareSignedUpload(supabase as never, "waivers", "org-1", "application/pdf")

    expect(slot).toEqual({ path: expect.stringMatching(/^org-1\/[0-9a-f-]{36}\.pdf$/), token: "t" })
    expect(supabase.storage.from).toHaveBeenCalledWith("waivers")

    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    createSignedUploadUrl.mockResolvedValue({ data: null, error: { message: "nope" } })
    await expect(prepareSignedUpload(supabase as never, "waivers", "org-1", "application/pdf")).resolves.toBeNull()
  })
})

describe("storedFile", () => {
  function client(entries: unknown[] | null, error: unknown = null) {
    const list = vi.fn().mockResolvedValue({ data: entries, error })
    return { list, supabase: { storage: { from: () => ({ list }) } } as never }
  }

  it("reads the size and type storage recorded for the file", async () => {
    const { list, supabase } = client([{ name: `${NAME}.pdf`, metadata: { size: 2048, mimetype: "application/pdf" } }])

    await expect(storedFile(supabase, "waivers", `org-1/${NAME}.pdf`)).resolves.toEqual({ size: 2048, contentType: "application/pdf" })
    expect(list).toHaveBeenCalledWith("org-1", { search: `${NAME}.pdf`, limit: 10 })
  })

  it("is null for a file that isn't there, or one storage knows nothing about", async () => {
    await expect(storedFile(client([]).supabase, "waivers", `org-1/${NAME}.pdf`)).resolves.toBeNull()
    await expect(
      storedFile(client([{ name: `${NAME}.pdf`, metadata: null }]).supabase, "waivers", `org-1/${NAME}.pdf`)
    ).resolves.toBeNull()
  })
})
