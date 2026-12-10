import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockMembership } = vi.hoisted(() => ({ mockGetUser: vi.fn(), mockMembership: vi.fn() }))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockMembership }) }) }),
  })),
}))

import { getOnboardingOrganization } from "./onboardingOrganization"

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321")
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon")
  mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } })
})

describe("getOnboardingOrganization", () => {
  it("returns what the organization set for onboarding, with the photo's public address", async () => {
    mockMembership.mockResolvedValue({
      data: {
        organization: {
          name: "Food Bank",
          contact_email: "hello@foodbank.org",
          estimated_review_time: " 1-2 weeks ",
          onboarding_tagline: "We feed Waterloo.",
          onboarding_image_path: "org-1/photo.jpg",
          waiver_path: "org-1/waiver.pdf",
        },
      },
      error: null,
    })

    await expect(getOnboardingOrganization()).resolves.toEqual({
      ok: true,
      data: {
        name: "Food Bank",
        contactEmail: "hello@foodbank.org",
        estimatedReviewTime: "1-2 weeks",
        tagline: "We feed Waterloo.",
        imageUrl: "http://127.0.0.1:54321/storage/v1/object/public/org-assets/org-1/photo.jpg",
        hasWaiver: true,
      },
    })
  })

  it("leaves out what the organization hasn't set", async () => {
    mockMembership.mockResolvedValue({
      data: {
        organization: {
          name: "Food Bank",
          contact_email: null,
          estimated_review_time: "  ",
          onboarding_tagline: null,
          onboarding_image_path: null,
          waiver_path: null,
        },
      },
      error: null,
    })

    await expect(getOnboardingOrganization()).resolves.toMatchObject({
      ok: true,
      data: { contactEmail: null, estimatedReviewTime: null, tagline: null, imageUrl: null, hasWaiver: false },
    })
  })

  it("is null before the person belongs to an organization", async () => {
    mockMembership.mockResolvedValue({ data: null, error: null })
    await expect(getOnboardingOrganization()).resolves.toEqual({ ok: true, data: null })
  })

  it("needs a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    await expect(getOnboardingOrganization()).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
  })
})
