import { beforeEach, describe, expect, it, vi } from "vitest"

const { mockGetUser, mockVolunteerEq, mockVolunteerMaybeSingle, mockConsentUpdate, mockConsentEq, mockFieldsEq, mockInsert, mockSingle } = vi.hoisted(
  () => ({
    mockGetUser: vi.fn(),
    mockVolunteerEq: vi.fn(),
    mockVolunteerMaybeSingle: vi.fn(),
    mockConsentUpdate: vi.fn(),
    mockConsentEq: vi.fn(),
    mockFieldsEq: vi.fn(),
    mockInsert: vi.fn(),
    mockSingle: vi.fn(),
  })
)

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: (table: string) => {
      if (table === "volunteers") {
        return {
          select: () => ({ eq: mockVolunteerEq.mockImplementation(() => ({ maybeSingle: mockVolunteerMaybeSingle })) }),
          update: mockConsentUpdate.mockImplementation(() => ({ eq: mockConsentEq })),
        }
      }
      if (table === "custom_fields") {
        // .eq("organization_id", ...).eq("entity_type", "application") resolves to the rows.
        return { select: () => ({ eq: () => ({ eq: mockFieldsEq }) }) }
      }
      if (table === "applications") {
        return { insert: mockInsert.mockImplementation(() => ({ select: () => ({ single: mockSingle }) })) }
      }
      throw new Error(`unexpected table: ${table}`)
    },
  })),
}))

import { submitVolunteerApplication } from "./applications"

const user = { id: "user-1", email: "person@example.com" }
const question = {
  id: "q1",
  organization_id: "org-1",
  entity_type: "application" as const,
  field_name: "Why do you want to volunteer?",
  field_type: "textarea" as const,
  required: true,
  options: [],
  position: 0,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
}

const resumePath = "volunteer-1/resume.pdf"

function volunteerWithQuestions(
  questions: (typeof question)[],
  organizationId: string | null = "org-1",
  consentAcceptedAt: string | null = null
) {
  mockGetUser.mockResolvedValue({ data: { user } })
  mockVolunteerMaybeSingle.mockResolvedValue({
    data: { id: "volunteer-1", organization_id: organizationId, consent_accepted_at: consentAcceptedAt },
    error: null,
  })
  mockConsentEq.mockResolvedValue({ error: null })
  mockFieldsEq.mockResolvedValue({ data: questions, error: null })
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe("submitVolunteerApplication", () => {
  it("returns a validation error when the resume is missing", async () => {
    const result = await submitVolunteerApplication({}, undefined, true)

    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { resumePath: ["Attach your resume as a PDF"] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("returns unauthenticated when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(submitVolunteerApplication({}, resumePath, true)).resolves.toEqual({
      ok: false,
      error: { type: "unauthenticated" },
    })
  })

  it("returns no-profile when the caller has no volunteer profile yet", async () => {
    mockGetUser.mockResolvedValue({ data: { user } })
    mockVolunteerMaybeSingle.mockResolvedValue({ data: null, error: null })

    await expect(submitVolunteerApplication({}, resumePath, true)).resolves.toEqual({
      ok: false,
      error: { type: "no-profile" },
    })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it("inserts answers keyed by question id and the resume path for the caller's own volunteer_id, dropping anything else", async () => {
    volunteerWithQuestions([question])
    mockSingle.mockResolvedValue({ data: { id: "application-1" }, error: null })

    const result = await submitVolunteerApplication({ q1: "I like helping", phone: "555-123-4567" }, resumePath, true)

    expect(result).toEqual({ ok: true, data: { id: "application-1" } })
    expect(mockVolunteerEq).toHaveBeenCalledWith("user_id", user.id)
    expect(mockInsert).toHaveBeenCalledWith({
      volunteer_id: "volunteer-1",
      responses: { q1: "I like helping" },
      resume_path: resumePath,
    })
  })

  it("saves the resume's original name and size beside its path, never in it", async () => {
    volunteerWithQuestions([])
    mockSingle.mockResolvedValue({ data: { id: "application-1" }, error: null })

    const result = await submitVolunteerApplication({}, resumePath, true, { name: " Jane Doe CV.pdf ", size: 2048 })

    expect(result).toEqual({ ok: true, data: { id: "application-1" } })
    expect(mockInsert).toHaveBeenCalledWith({
      volunteer_id: "volunteer-1",
      responses: {},
      resume_path: resumePath,
      resume_file_name: "Jane Doe CV.pdf",
      resume_file_size: 2048,
    })
  })

  it("refuses file details that the database would not keep, before touching the session", async () => {
    for (const [file, message] of [
      [{ name: "", size: 2048 }, "The resume needs a file name"],
      [{ name: `${"a".repeat(256)}`, size: 2048 }, "Rename the resume to 255 characters or fewer"],
      [{ name: "cv.pdf", size: 0 }, "The resume file is empty"],
      [{ name: "cv.pdf", size: 5 * 1024 * 1024 + 1 }, "Attach a PDF of 5 MB or less"],
      ["cv.pdf", "Invalid input: expected object, received string"],
    ] as const) {
      await expect(submitVolunteerApplication({}, resumePath, true, file)).resolves.toEqual({
        ok: false,
        error: { type: "validation", fieldErrors: { resumeFile: [message] } },
      })
    }
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("never takes file details without a resume path", async () => {
    const result = await submitVolunteerApplication({}, undefined, true, { name: "cv.pdf", size: 2048 })

    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { resumePath: ["Attach your resume as a PDF"] } },
    })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it("returns a validation error keyed by question id when a required question isn't answered", async () => {
    volunteerWithQuestions([question])

    await expect(submitVolunteerApplication({}, resumePath, true)).resolves.toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { q1: ["Why do you want to volunteer? is required"] } },
    })
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it("applies with no answers when the organization asks no questions", async () => {
    volunteerWithQuestions([])
    mockSingle.mockResolvedValue({ data: { id: "application-1" }, error: null })

    await expect(submitVolunteerApplication(undefined, resumePath, true)).resolves.toEqual({
      ok: true,
      data: { id: "application-1" },
    })
    expect(mockInsert).toHaveBeenCalledWith({ volunteer_id: "volunteer-1", responses: {}, resume_path: resumePath })
  })

  it("doesn't look up questions for a profile that hasn't joined an organization", async () => {
    volunteerWithQuestions([question], null)
    mockSingle.mockResolvedValue({ data: { id: "application-1" }, error: null })

    await expect(submitVolunteerApplication({}, resumePath, true)).resolves.toEqual({
      ok: true,
      data: { id: "application-1" },
    })
    expect(mockFieldsEq).not.toHaveBeenCalled()
  })

  it.each([
    ["23505", "duplicate key value", { type: "duplicate" }],
    ["42501", "new row violates row-level security policy", { type: "not-eligible" }],
    ["22023", "Why do you want to volunteer? is required", { type: "validation", fieldErrors: { answers: ["Why do you want to volunteer? is required"] } }],
    ["08006", "connection failure", { type: "backend", message: "Something went wrong. Please try again." }],
  ])("maps database error %s", async (code, message, error) => {
    volunteerWithQuestions([])
    mockSingle.mockResolvedValue({ data: null, error: { code, message } })

    await expect(submitVolunteerApplication({}, resumePath, true)).resolves.toEqual({ ok: false, error })
  })

  it("refuses to submit when the terms were not accepted, before touching the session", async () => {
    const result = await submitVolunteerApplication({}, resumePath, false)

    expect(result).toEqual({
      ok: false,
      error: { type: "validation", fieldErrors: { agreedToTerms: ["You must accept the terms to continue"] } },
    })
    expect(mockGetUser).not.toHaveBeenCalled()
  })

  it("records consent at submit, before the application is inserted", async () => {
    volunteerWithQuestions([])
    mockSingle.mockResolvedValue({ data: { id: "application-1" }, error: null })

    await submitVolunteerApplication({}, resumePath, true)

    expect(mockConsentUpdate).toHaveBeenCalledTimes(1)
    expect(mockConsentUpdate.mock.calls[0][0].consent_accepted_at).toBeTruthy()
    expect(mockConsentEq).toHaveBeenCalledWith("id", "volunteer-1")
    expect(mockConsentUpdate.mock.invocationCallOrder[0]).toBeLessThan(mockInsert.mock.invocationCallOrder[0])
  })

  it("leaves consent alone when it was already recorded", async () => {
    volunteerWithQuestions([], "org-1", "2026-11-01T00:00:00Z")
    mockSingle.mockResolvedValue({ data: { id: "application-1" }, error: null })

    await submitVolunteerApplication({}, resumePath, true)

    expect(mockConsentUpdate).not.toHaveBeenCalled()
  })

  it("does not insert the application when consent could not be saved", async () => {
    volunteerWithQuestions([])
    mockConsentEq.mockResolvedValue({ error: { code: "XX000", message: "boom" } })

    const result = await submitVolunteerApplication({}, resumePath, true)

    expect(result.ok).toBe(false)
    expect(mockInsert).not.toHaveBeenCalled()
  })
})
