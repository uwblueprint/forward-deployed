import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  mockGetUser,
  mockFrom,
  mockVolunteerMaybeSingle,
  mockUpdate,
  mockUpdateEq,
  mockUpdateMaybeSingle,
  mockAvailabilityDeleteEq,
  mockAvailabilityInsert,
} = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockVolunteerMaybeSingle: vi.fn(),
  mockUpdate: vi.fn(),
  mockUpdateEq: vi.fn(),
  mockUpdateMaybeSingle: vi.fn(),
  mockAvailabilityDeleteEq: vi.fn(),
  mockAvailabilityInsert: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom.mockImplementation((table: string) => {
      if (table === "volunteers") {
        return {
          select: () => ({ eq: () => ({ maybeSingle: mockVolunteerMaybeSingle }) }),
          update: mockUpdate.mockImplementation(() => ({
            eq: mockUpdateEq.mockImplementation(() => ({
              select: () => ({ maybeSingle: mockUpdateMaybeSingle }),
            })),
          })),
        }
      }
      if (table === "volunteer_availability") {
        return {
          delete: () => ({ eq: mockAvailabilityDeleteEq }),
          insert: mockAvailabilityInsert,
        }
      }
      throw new Error(`unexpected table: ${table}`)
    }),
  })),
}))

import { updateMyOnboardingDetails, updateMyVolunteerProfile, updateVolunteerProfile } from "./volunteerProfile"

const user = { id: "user-1", email: "person@example.com" }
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
  mockAvailabilityDeleteEq.mockResolvedValue({ error: null })
  mockAvailabilityInsert.mockResolvedValue({ error: null })
})

describe("updateVolunteerProfile", () => {
  it("reads a malformed volunteer id as not found, without asking the database", async () => {
    const result = await updateVolunteerProfile("not-a-uuid", validPayload)

    expect(result).toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns a validation error for a malformed payload", async () => {
    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", {})

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.type).toBe("validation")
    }
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", validPayload)

    expect(result).toEqual({ ok: false, error: { type: "unauthenticated" } })
  })

  it("updates only the editable profile columns - never status or consent_accepted_at", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "30000000-0000-4000-8000-0000000000a1" }, error: null })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", validPayload)

    expect(result).toEqual({ ok: true, data: { id: "30000000-0000-4000-8000-0000000000a1" } })
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "30000000-0000-4000-8000-0000000000a1")
    expect(mockUpdate).toHaveBeenCalledWith({
      phone: "555-123-4567",
      location: "Waterloo",
      skills: ["First aid"],
      emergency_contact_name: "Jamie",
      emergency_contact_phone: "555-987-6543",
      emergency_contact_relationship: "Friend",
    })
    const sentColumns = Object.keys(mockUpdate.mock.calls[0][0])
    expect(sentColumns).not.toContain("status")
    expect(sentColumns).not.toContain("consent_accepted_at")
    expect(sentColumns).not.toContain("availability_days")
    expect(sentColumns).not.toContain("shift_preference")
  })

  it("saves no skills and a blank emergency contact as none", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "30000000-0000-4000-8000-0000000000a1" }, error: null })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", {
      ...validPayload,
      skills: [],
      emergencyContactName: "",
      emergencyContactPhone: " ",
      emergencyContactRelationship: "",
    })

    expect(result.ok).toBe(true)
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        skills: [],
        emergency_contact_name: null,
        emergency_contact_phone: null,
        emergency_contact_relationship: null,
      })
    )
  })

  it("replaces the availability grid wholesale: deletes the old rows, then inserts the new selection", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "30000000-0000-4000-8000-0000000000a1" }, error: null })

    await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", {
      ...validPayload,
      availability: [
        { weekday: "saturday", shift: "morning" },
        { weekday: "tuesday", shift: "evening" },
      ],
    })

    expect(mockAvailabilityDeleteEq).toHaveBeenCalledWith("volunteer_id", "30000000-0000-4000-8000-0000000000a1")
    expect(mockAvailabilityInsert).toHaveBeenCalledWith([
      { volunteer_id: "30000000-0000-4000-8000-0000000000a1", weekday: "saturday", shift: "morning" },
      { volunteer_id: "30000000-0000-4000-8000-0000000000a1", weekday: "tuesday", shift: "evening" },
    ])
  })

  it("doesn't touch availability at all when the volunteers row update fails (not-found)", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: null, error: null })

    await updateVolunteerProfile("30000000-0000-4000-8000-0000000000b2", validPayload)

    expect(mockAvailabilityDeleteEq).not.toHaveBeenCalled()
    expect(mockAvailabilityInsert).not.toHaveBeenCalled()
  })

  it("returns not-found when RLS filters the row out (not self, not staff-in-org, or missing)", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: null, error: null })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000b2", validPayload)

    expect(result).toEqual({ ok: false, error: { type: "not-found" } })
  })

  it("returns a backend error when the profile update query fails", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", validPayload)

    expect(result).toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })

  it("returns a backend error when replacing availability fails", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "30000000-0000-4000-8000-0000000000a1" }, error: null })
    mockAvailabilityInsert.mockResolvedValue({ error: { message: "boom" } })

    const result = await updateVolunteerProfile("30000000-0000-4000-8000-0000000000a1", validPayload)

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
  })

  it("resolves the caller's own volunteer_id and updates just their phone, leaving status/consent alone", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockVolunteerMaybeSingle.mockResolvedValue({ data: { id: "30000000-0000-4000-8000-0000000000a1" }, error: null })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "30000000-0000-4000-8000-0000000000a1" }, error: null })

    const result = await updateMyVolunteerProfile({ ...validPayload, phone: "555-000-0000" })

    expect(result).toEqual({ ok: true, data: { id: "30000000-0000-4000-8000-0000000000a1" } })
    expect(mockUpdateEq).toHaveBeenCalledWith("id", "30000000-0000-4000-8000-0000000000a1")
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ phone: "555-000-0000" })
    )
    const sentColumns = Object.keys(mockUpdate.mock.calls[0][0])
    expect(sentColumns).not.toContain("status")
    expect(sentColumns).not.toContain("consent_accepted_at")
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
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it("reports no profile, and leaves availability alone, when the caller has none", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: null, error: null })

    expect(await updateMyOnboardingDetails(details)).toEqual({ ok: false, error: { type: "no-profile" } })
    expect(mockAvailabilityDeleteEq).not.toHaveBeenCalled()
  })

  it("saves only phone, location and availability on the caller's own profile", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "volunteer-1" }, error: null })

    expect(await updateMyOnboardingDetails(details)).toEqual({ ok: true, data: { id: "volunteer-1" } })
    expect(mockUpdate).toHaveBeenCalledWith({ phone: "555-123-4567", location: "Waterloo" })
    expect(mockUpdateEq).toHaveBeenCalledWith("user_id", "user-1")
    expect(mockAvailabilityDeleteEq).toHaveBeenCalledWith("volunteer_id", "volunteer-1")
    expect(mockAvailabilityInsert).toHaveBeenCalledWith([
      { volunteer_id: "volunteer-1", weekday: "tuesday", shift: "evening" },
    ])
  })

  it("saves the wizard's date of birth as a date, and leaves it alone when My Profile sends none", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockUpdateMaybeSingle.mockResolvedValue({ data: { id: "volunteer-1" }, error: null })

    expect(await updateMyOnboardingDetails({ ...details, dateOfBirth: "25/12/1990" })).toEqual({
      ok: true,
      data: { id: "volunteer-1" },
    })
    expect(mockUpdate).toHaveBeenCalledWith({ phone: "555-123-4567", location: "Waterloo", date_of_birth: "1990-12-25" })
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
    mockUpdateMaybeSingle.mockResolvedValue({ data: null, error: { message: "column secret does not exist" } })

    expect(await updateMyOnboardingDetails(details)).toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
