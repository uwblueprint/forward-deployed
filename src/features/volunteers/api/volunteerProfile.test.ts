import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockFrom, mockVolunteerMaybeSingle, mockRpc } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockVolunteerMaybeSingle: vi.fn(),
  mockRpc: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
    from: mockFrom.mockImplementation((table: string) => {
      if (table === "volunteers") {
        return { select: () => ({ eq: () => ({ maybeSingle: mockVolunteerMaybeSingle }) }) }
      }
      throw new Error(`unexpected table: ${table}`)
    }),
  })),
}))

import { updateMyOnboardingDetails, updateMyVolunteerProfile, updateVolunteerProfile } from "./volunteerProfile"

const user = { id: "user-1", email: "person@example.com" }
const volunteerId = "30000000-0000-4000-8000-0000000000a1"
const validPayload = {
  phone: "555-123-4567",
  location: "Waterloo",
  availability: [{ weekday: "monday", shift: "morning" }],
  skills: ["First aid"],
  emergencyContactName: "Jamie",
  emergencyContactPhone: "555-987-6543",
  emergencyContactRelationship: "Friend",
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("updateVolunteerProfile", () => {
  it("reads a malformed volunteer id as not found, without asking the database", async () => {
    const result = await updateVolunteerProfile("not-a-uuid", validPayload)

    expect(result).toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns a validation error for a malformed payload", async () => {
    const result = await updateVolunteerProfile(volunteerId, {})

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.type).toBe("validation")
    }
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const result = await updateVolunteerProfile(volunteerId, validPayload)

    expect(result).toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("saves the profile and its availability in one database call - never status or consent", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: volunteerId, error: null })

    const result = await updateVolunteerProfile(volunteerId, validPayload)

    expect(result).toEqual({ ok: true, data: { id: volunteerId } })
    expect(mockRpc).toHaveBeenCalledTimes(1)
    expect(mockRpc).toHaveBeenCalledWith("update_volunteer_profile", {
      target_volunteer_id: volunteerId,
      new_phone: "555-123-4567",
      new_location: "Waterloo",
      new_skills: ["First aid"],
      new_availability: [{ weekday: "monday", shift: "morning" }],
      new_emergency_contact_name: "Jamie",
      new_emergency_contact_phone: "555-987-6543",
      new_emergency_contact_relationship: "Friend",
    })
    const sentArgs = Object.keys(mockRpc.mock.calls[0][1])
    expect(sentArgs.some((name) => /status|consent/.test(name))).toBe(false)
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("leaves a blank emergency contact out, which the database stores as none, and saves no skills", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: volunteerId, error: null })

    const result = await updateVolunteerProfile(volunteerId, {
      ...validPayload,
      skills: [],
      emergencyContactName: "",
      emergencyContactPhone: " ",
      emergencyContactRelationship: "",
    })

    expect(result.ok).toBe(true)
    const args = mockRpc.mock.calls[0][1]
    expect(args.new_skills).toEqual([])
    expect(args.new_emergency_contact_name).toBeUndefined()
    expect(args.new_emergency_contact_phone).toBeUndefined()
    expect(args.new_emergency_contact_relationship).toBeUndefined()
    // Undefined keys are dropped from the request, so the defaults (null) apply.
    expect(JSON.parse(JSON.stringify(args))).not.toHaveProperty("new_emergency_contact_name")
  })

  it("sends the whole availability grid as day x shift pairs, to replace the old one", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: volunteerId, error: null })

    await updateVolunteerProfile(volunteerId, {
      ...validPayload,
      availability: [
        { weekday: "saturday", shift: "morning" },
        { weekday: "tuesday", shift: "evening" },
      ],
    })

    expect(mockRpc.mock.calls[0][1].new_availability).toEqual([
      { weekday: "saturday", shift: "morning" },
      { weekday: "tuesday", shift: "evening" },
    ])
  })

  it("returns not-found when the database saves nothing (not self, not staff-in-org, or missing)", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: null, error: null })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000b2", validPayload)

    expect(result).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("returns a backend error, without the database's message, when the save fails (a bad slot undoes all of it)", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: null, error: { code: "22P02", message: "invalid input value for enum weekday" } })

    const result = await updateVolunteerProfile(volunteerId, validPayload)

    expect(result).toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })
})

describe("updateMyVolunteerProfile", () => {
  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(updateMyVolunteerProfile(validPayload)).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })
  })

  it("returns no-profile when the caller has no volunteer profile yet", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockVolunteerMaybeSingle.mockResolvedValue({ data: null, error: null })

    await expect(updateMyVolunteerProfile(validPayload)).resolves.toEqual({
      ok: false,
      error: { type: "no-profile" },
    })
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("resolves the caller's own volunteer_id and saves their profile with it", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockVolunteerMaybeSingle.mockResolvedValue({ data: { id: volunteerId }, error: null })
    mockRpc.mockResolvedValue({ data: volunteerId, error: null })

    const result = await updateMyVolunteerProfile({ ...validPayload, phone: "555-000-0000" })

    expect(result).toEqual({ ok: true, data: { id: volunteerId } })
    expect(mockRpc).toHaveBeenCalledWith(
      "update_volunteer_profile",
      expect.objectContaining({ target_volunteer_id: volunteerId, new_phone: "555-000-0000" })
    )
  })
})

describe("updateMyOnboardingDetails", () => {
  const details = {
    phone: "555-123-4567",
    location: "Waterloo",
    availability: [{ weekday: "tuesday", shift: "evening" }],
  }

  it("refuses a payload the wizard's own steps would refuse", async () => {
    const result = await updateMyOnboardingDetails({ ...details, availability: [] })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.error.type).toBe("validation")
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("is unauthenticated without a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    expect(await updateMyOnboardingDetails(details)).toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(mockRpc).not.toHaveBeenCalled()
  })

  it("reports no profile when the database finds none for the caller", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: null, error: null })

    expect(await updateMyOnboardingDetails(details)).toEqual({ ok: false, error: { type: "no-profile" } })
  })

  it("saves phone, location and availability on the caller's own profile in one database call", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: "volunteer-1", error: null })

    expect(await updateMyOnboardingDetails(details)).toEqual({ ok: true, data: { id: "volunteer-1" } })
    expect(mockRpc).toHaveBeenCalledTimes(1)
    expect(mockRpc).toHaveBeenCalledWith("update_my_onboarding_details", {
      new_phone: "555-123-4567",
      new_location: "Waterloo",
      new_availability: [{ weekday: "tuesday", shift: "evening" }],
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("saves the wizard's date of birth as a date, and leaves it out when My Profile sends none", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: "volunteer-1", error: null })

    expect(await updateMyOnboardingDetails({ ...details, dateOfBirth: "25/12/1990" })).toEqual({
      ok: true,
      data: { id: "volunteer-1" },
    })
    expect(mockRpc.mock.calls[0][1]).toEqual(expect.objectContaining({ new_date_of_birth: "1990-12-25" }))

    await updateMyOnboardingDetails(details)
    expect(mockRpc.mock.calls[1][1]).not.toHaveProperty("new_date_of_birth")
  })

  it("refuses a date of birth outside the database's range", async () => {
    const result = await updateMyOnboardingDetails({ ...details, dateOfBirth: "01/01/1900" })

    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { dateOfBirth: ["Enter a date after 1 January 1900"] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("hides the database's own message when the save fails", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockRpc.mockResolvedValue({ data: null, error: { message: "column secret does not exist" } })

    expect(await updateMyOnboardingDetails(details)).toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
