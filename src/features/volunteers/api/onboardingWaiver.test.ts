import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockVolunteer, mockCreateSignedUploadUrl, buckets } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockVolunteer: vi.fn(),
  mockCreateSignedUploadUrl: vi.fn(),
  buckets: [] as string[],
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockVolunteer }) }) }),
    storage: {
      from: (bucket: string) => {
        buckets.push(bucket)
        return { createSignedUploadUrl: mockCreateSignedUploadUrl }
      },
    },
  })),
}))

import { prepareSignedWaiverUpload } from "./onboardingWaiver"

beforeEach(() => {
  vi.clearAllMocks()
  buckets.length = 0
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
  mockVolunteer.mockResolvedValue({ data: { id: "volunteer-1" }, error: null })
  mockCreateSignedUploadUrl.mockResolvedValue({ data: { token: "t" }, error: null })
})

describe("prepareSignedWaiverUpload", () => {
  it("signs an upload in the applicant's own folder of the signed-waivers bucket", async () => {
    const result = await prepareSignedWaiverUpload({ contentType: "image/jpeg", size: 2048 })

    expect(result).toEqual({ ok: true, data: { path: expect.stringMatching(/^volunteer-1\/[0-9a-f-]{36}\.jpg$/), token: "t" } })
    expect(buckets).toEqual(["signed-waivers"])
  })

  it.each([
    [{ contentType: "application/msword", size: 10 }, "Attach a PDF or a photo (JPG, PNG or WebP)"],
    [{ contentType: "application/pdf", size: 5 * 1024 * 1024 + 1 }, "Attach a file of 5 MB or less"],
    [{ contentType: "application/pdf", size: 0 }, "Attach a file that isn’t empty"],
    ["waiver.pdf", "Attach the signed waiver"],
  ])("refuses %j before asking anyone", async (input, message) => {
    await expect(prepareSignedWaiverUpload(input)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { waiver: [message] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("needs a session and a volunteer profile", async () => {
    mockVolunteer.mockResolvedValue({ data: null, error: null })
    await expect(prepareSignedWaiverUpload({ contentType: "application/pdf", size: 10 })).resolves.toEqual({
      ok: false,
      error: { type: "no-profile" },
    })

    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(prepareSignedWaiverUpload({ contentType: "application/pdf", size: 10 })).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })
    expect(mockCreateSignedUploadUrl).not.toHaveBeenCalled()
  })
})
