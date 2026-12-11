import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockFrom, mockRpc } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockRpc: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
    from: mockFrom,
  })),
}))

import { submitVolunteerOnboarding } from "./volunteerProfile"

const user = { id: "user-1", email: "person@example.com" }
const validPayload = {
  phone: "555-123-4567",
  location: "Waterloo",
  dateOfBirth: "25/12/1990",
  availability: [
    { weekday: "monday", shift: "morning" },
    { weekday: "friday", shift: "evening" },
  ],
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("submitVolunteerOnboarding", () => {
  it("returns a validation error for a malformed payload", async () => {
    const result = await submitVolunteerOnboarding({})

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.type).toBe("validation")
    }
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("requires a valid date of birth before touching the database", async () => {
    const missing = await submitVolunteerOnboarding({ ...validPayload, dateOfBirth: undefined })
    const future = await submitVolunteerOnboarding({ ...validPayload, dateOfBirth: "01/01/2999" })

    expect(missing).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { dateOfBirth: ["Date of birth is required"] } },
    })
    expect(future).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { dateOfBirth: ["Date of birth can't be in the future"] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(submitVolunteerOnboarding(validPayload)).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })
  })

  it("creates the profile and its availability in one database call, without skills or emergency contact", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: "volunteer-1", error: null })

    const result = await submitVolunteerOnboarding(validPayload)

    expect(result).toEqual({ ok: true, data: { id: "volunteer-1" } })
    expect(mockRpc).toHaveBeenCalledTimes(1)
    expect(mockRpc).toHaveBeenCalledWith("create_my_volunteer_profile", {
      new_phone: "555-123-4567",
      new_location: "Waterloo",
      new_date_of_birth: "1990-12-25",
      new_availability: [
        { weekday: "monday", shift: "morning" },
        { weekday: "friday", shift: "evening" },
      ],
    })
    const sentArgs = Object.keys(mockRpc.mock.calls[0][1])
    expect(sentArgs.some((name) => /consent|skills|emergency|resume|user_id/.test(name))).toBe(false)
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("returns a backend error, without the database's message, when the save fails (nothing is left half-saved)", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: null, error: { code: "22P02", message: "invalid input value for enum shift" } })

    const result = await submitVolunteerOnboarding(validPayload)

    expect(result).toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })

  it("returns a backend error when no profile id comes back", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: null, error: null })

    const result = await submitVolunteerOnboarding(validPayload)

    expect(result).toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })
})
