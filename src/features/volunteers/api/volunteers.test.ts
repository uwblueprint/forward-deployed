import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockFrom, mockVolunteersInsert, mockInsertSingle, mockAvailabilityInsert } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockFrom: vi.fn(),
  mockVolunteersInsert: vi.fn(),
  mockInsertSingle: vi.fn(),
  mockAvailabilityInsert: vi.fn(),
}))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom.mockImplementation((table: string) => {
      if (table === "volunteers") {
        return {
          insert: mockVolunteersInsert.mockImplementation(() => ({
            select: () => ({ single: mockInsertSingle }),
          })),
        }
      }
      if (table === "volunteer_availability") {
        return { insert: mockAvailabilityInsert }
      }
      throw new Error(`unexpected table: ${table}`)
    }),
  })),
}))

import { submitVolunteerOnboarding } from "./volunteers"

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
  mockAvailabilityInsert.mockResolvedValue({ error: null })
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

  it("inserts the profile without skills, emergency contact, or availability columns - those live elsewhere now", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockInsertSingle.mockResolvedValue({ data: { id: "volunteer-1" }, error: null })

    const result = await submitVolunteerOnboarding(validPayload)

    expect(result).toEqual({ ok: true, data: { id: "volunteer-1" } })
    const insertedRow = mockVolunteersInsert.mock.calls[0][0]
    expect(insertedRow.user_id).toBe(user.id)
    expect(insertedRow.phone).toBe("555-123-4567")
    expect(insertedRow.location).toBe("Waterloo")
    expect(insertedRow.date_of_birth).toBe("1990-12-25")
    expect(Object.keys(insertedRow)).not.toContain("consent_accepted_at")
    expect(Object.keys(insertedRow)).not.toContain("skills")
    expect(Object.keys(insertedRow)).not.toContain("emergency_contact_name")
    expect(Object.keys(insertedRow)).not.toContain("availability_days")
    expect(Object.keys(insertedRow)).not.toContain("shift_preference")
    expect(Object.keys(insertedRow)).not.toContain("resume_path")
  })

  it("inserts one availability_grid row per selected day x shift cell, for the new volunteer_id", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockInsertSingle.mockResolvedValue({ data: { id: "volunteer-1" }, error: null })

    await submitVolunteerOnboarding(validPayload)

    expect(mockAvailabilityInsert).toHaveBeenCalledWith([
      { volunteer_id: "volunteer-1", weekday: "monday", shift: "morning" },
      { volunteer_id: "volunteer-1", weekday: "friday", shift: "evening" },
    ])
  })

  it("returns a backend error when the profile insert fails, without touching availability", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockInsertSingle.mockResolvedValue({ data: null, error: { message: "boom" } })

    const result = await submitVolunteerOnboarding(validPayload)

    expect(result).toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
    expect(mockAvailabilityInsert).not.toHaveBeenCalled()
  })

  it("returns a backend error when inserting availability fails", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockInsertSingle.mockResolvedValue({ data: { id: "volunteer-1" }, error: null })
    mockAvailabilityInsert.mockResolvedValue({ error: { message: "boom" } })

    const result = await submitVolunteerOnboarding(validPayload)

    expect(result).toEqual({ ok: false, error: { type: "backend", message: "Something went wrong. Please try again." } })
  })
})
