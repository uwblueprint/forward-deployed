import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockPrepare, mockDiscard, mockUploadToSignedUrl, mockFrom } = vi.hoisted(() => ({
  mockPrepare: vi.fn(),
  mockDiscard: vi.fn(),
  mockUploadToSignedUrl: vi.fn(),
  mockFrom: vi.fn(),
}))

vi.mock("../api/actions", () => ({ prepareEventFileUploadAction: mockPrepare, discardEventFileAction: mockDiscard }))
vi.mock("@/lib/supabase/client", () => ({ createBrowserSupabaseClient: () => ({ storage: { from: mockFrom } }) }))

import { discardUpload, uploadEventFile } from "./eventFileUpload"

const png = new File(["x"], "cover.png", { type: "image/png" })

beforeEach(() => {
  vi.clearAllMocks()
  mockFrom.mockReturnValue({ uploadToSignedUrl: mockUploadToSignedUrl })
  mockUploadToSignedUrl.mockResolvedValue({ data: { path: "org-1/a.png" }, error: null })
  mockPrepare.mockResolvedValue({
    ok: true,
    data: { kind: "cover", bucket: "event-covers", path: "org-1/a.png", token: "t1" },
  })
})

describe("uploadEventFile", () => {
  it("asks the server where the file goes, then sends it straight to Storage", async () => {
    await expect(uploadEventFile("cover", png)).resolves.toEqual({ ok: true, path: "org-1/a.png" })
    expect(mockPrepare).toHaveBeenCalledWith("cover", { name: "cover.png", type: "image/png", size: 1 })
    expect(mockFrom).toHaveBeenCalledWith("event-covers")
    expect(mockUploadToSignedUrl).toHaveBeenCalledWith("org-1/a.png", "t1", png, { contentType: "image/png" })
  })

  it("refuses the wrong type before asking the server", async () => {
    const gif = new File(["x"], "a.gif", { type: "image/gif" })
    await expect(uploadEventFile("cover", gif)).resolves.toEqual({
      ok: false,
      message: "Choose a JPEG, PNG or WebP image of 5 MB or less.",
    })
    expect(mockPrepare).not.toHaveBeenCalled()
  })

  it("passes on the server's reason or a storage failure", async () => {
    mockPrepare.mockResolvedValueOnce({ ok: false, error: { type: "validation", fieldErrors: { file: ["Too big"] } } })
    await expect(uploadEventFile("cover", png)).resolves.toEqual({ ok: false, message: "Too big" })

    mockUploadToSignedUrl.mockResolvedValueOnce({ data: null, error: { message: "denied" } })
    await expect(uploadEventFile("cover", png)).resolves.toEqual({
      ok: false,
      message: "Couldn't upload the file. Try again.",
    })

    mockPrepare.mockRejectedValueOnce(new Error("offline"))
    await expect(uploadEventFile("cover", png)).resolves.toEqual({
      ok: false,
      message: "Couldn't upload the file. Check your connection and try again.",
    })
  })
})

describe("discardUpload", () => {
  it("asks the server to remove the upload and ignores a failure", async () => {
    mockDiscard.mockRejectedValue(new Error("offline"))
    expect(() => discardUpload("waiver", "org-1/w.pdf")).not.toThrow()
    expect(mockDiscard).toHaveBeenCalledWith("waiver", "org-1/w.pdf")
  })
})
