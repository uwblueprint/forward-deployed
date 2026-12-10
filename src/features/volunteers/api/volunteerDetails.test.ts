import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  mockGetUser,
  mockGetUserRole,
  mockFrom,
  mockVolunteer,
  mockApplication,
  mockRegistrations,
  mockOrganization,
  mockCustomFields,
  mockDescriptions,
  mockRpc,
  mockWaivers,
  mockNoteEntries,
  mockLegacyNote,
} = vi.hoisted(() => ({
    mockCustomFields: vi.fn(),
    mockDescriptions: vi.fn(),
    mockRpc: vi.fn(),
    mockWaivers: vi.fn(),
    mockNoteEntries: vi.fn(),
    mockLegacyNote: vi.fn(),
    mockGetUser: vi.fn(),
    mockGetUserRole: vi.fn(),
    mockFrom: vi.fn(),
    mockVolunteer: vi.fn(),
    mockApplication: vi.fn(),
    mockRegistrations: vi.fn(),
    mockOrganization: vi.fn(),
  }))

vi.mock("@/features/auth", () => ({ getUserRole: mockGetUserRole }))

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
    from: mockFrom.mockImplementation((table: string) => {
      if (table === "volunteers") {
        return { select: () => ({ eq: () => ({ maybeSingle: mockVolunteer }) }) }
      }
      if (table === "applications") {
        return {
          select: () => ({
            eq: () => ({ order: () => ({ order: () => ({ limit: () => ({ maybeSingle: mockApplication }) }) }) }),
          }),
        }
      }
      if (table === "registrations") {
        return { select: () => ({ eq: mockRegistrations }) }
      }
      if (table === "organizations") {
        return { select: () => ({ eq: () => ({ maybeSingle: mockOrganization }) }) }
      }
      if (table === "custom_fields") {
        // Today's questions for an old application (.in().eq().order().order()), or helper text (.in()).
        return {
          select: () => ({
            in: () => ({
              eq: () => ({ order: () => ({ order: mockCustomFields }) }),
              then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
                Promise.resolve(mockDescriptions()).then(resolve, reject),
            }),
          }),
        }
      }
      if (table === "signed_waivers") {
        return { select: () => ({ eq: () => ({ order: mockWaivers }) }) }
      }
      if (table === "application_note_entries") {
        return { select: () => ({ eq: () => ({ order: mockNoteEntries }) }) }
      }
      if (table === "application_notes") {
        return { select: () => ({ eq: () => ({ maybeSingle: mockLegacyNote }) }) }
      }
      throw new Error(`unexpected table: ${table}`)
    }),
  })),
}))

import { getVolunteerDetails } from "./volunteerDetails"

const VOLUNTEER_ID = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"
const Q1 = "aaaaaaaa-0000-4000-8000-000000000001"
const Q2 = "aaaaaaaa-0000-4000-8000-000000000002"
const ORG_ID = "11111111-2222-4333-8444-555555555555"

const volunteerRow = {
  id: VOLUNTEER_ID,
  user_id: "user-2",
  organization_id: ORG_ID,
  status: "approved",
  phone: "555-123-4567",
  location: "Waterloo",
  availability_days: ["monday"],
  shift_preference: "morning",
  skills: ["Cooking"],
  emergency_contact_name: "Jamie",
  emergency_contact_phone: "555-987-6543",
  emergency_contact_relationship: "Friend",
  consent_accepted_at: "2026-11-01T00:00:00Z",
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
  user: { id: "user-2", first_name: "Sam", last_name: "Lee", email: "sam@example.com" },
}

function event(id: string, startsAt: string, hours: number) {
  const endsAt = new Date(Date.parse(startsAt) + hours * 3_600_000).toISOString()
  return { id, title: `Event ${id}`, starts_at: startsAt, ends_at: endsAt, status: "completed" }
}

function staff(role: "admin" | "manager" = "manager") {
  mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
  mockGetUserRole.mockResolvedValue(role)
}

function found() {
  mockVolunteer.mockResolvedValue({ data: volunteerRow, error: null })
  mockApplication.mockResolvedValue({
    data: {
      id: "app-1",
      status: "rejected",
      applicant_message: "Not this season",
      submitted_at: "2026-11-02T00:00:00Z",
      reviewed_at: "2026-11-03T00:00:00Z",
      resume_path: "v1/resume.pdf",
      questions: [
        { id: Q1, field_name: "Why us?", field_type: "textarea", options: [], required: true },
        { id: Q2, field_name: "Do you drive?", field_type: "checkbox", options: [], required: false },
      ],
      responses: { [Q1]: "To help", stray: "dropped" },
    },
    error: null,
  })
  mockRegistrations.mockResolvedValue({
    data: [
      { id: "r1", status: "registered", attendance_status: "attended", event: event("e1", "2026-10-01T14:00:00.000Z", 3) },
      { id: "r2", status: "registered", attendance_status: "no_show", event: event("e2", "2026-10-15T14:00:00.000Z", 2) },
      { id: "r3", status: "registered", attendance_status: "attended", event: event("e3", "2026-09-01T14:00:00.000Z", 1.5) },
      { id: "r4", status: "cancelled", attendance_status: null, event: event("e4", "2026-12-01T14:00:00.000Z", 2) },
      { id: "r5", status: "registered", attendance_status: null, event: null },
    ],
    error: null,
  })
  mockOrganization.mockResolvedValue({ data: { settings: { skills: ["Cooking", "Driving", 3] } }, error: null })
}

beforeEach(() => {
  vi.resetAllMocks()
  mockRpc.mockResolvedValue({ data: [{ volunteer_id: VOLUNTEER_ID, last_active: "2026-10-01T14:00:00+00:00" }], error: null })
  mockWaivers.mockResolvedValue({ data: [], error: null })
  mockDescriptions.mockResolvedValue({ data: [], error: null })
  mockNoteEntries.mockResolvedValue({ data: [], error: null })
  mockLegacyNote.mockResolvedValue({ data: null, error: null })
})

describe("getVolunteerDetails", () => {
  it("never counts a cancelled signup toward hours, even if it was marked attended", async () => {
    staff()
    found()
    mockRegistrations.mockResolvedValue({
      data: [
        { id: "r1", status: "registered", attendance_status: "attended", event: event("e1", "2026-10-01T14:00:00.000Z", 3) },
        { id: "r2", status: "cancelled", attendance_status: "attended", event: event("e2", "2026-10-15T14:00:00.000Z", 2) },
      ],
      error: null,
    })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result).toMatchObject({ ok: true, data: { eventsAttended: 1, hours: 3 } })
  })

  it("returns the profile, latest application, and event history with hours", async () => {
    staff()
    found()

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    const { user, ...volunteer } = volunteerRow
    expect(result.data.volunteer).toEqual(volunteer)
    expect(result.data.user).toEqual(user)
    expect(result.data.latestApplication).toEqual({
      id: "app-1",
      status: "rejected",
      applicantMessage: "Not this season",
      submittedAt: "2026-11-02T00:00:00Z",
      reviewedAt: "2026-11-03T00:00:00Z",
      hasResume: true,
      // Submitted before the file's own name and size were kept.
      resumeFile: null,
      // Labelled with the questions as they were asked; an answer to no question is dropped.
      answers: [
        { questionId: Q1, question: "Why us?", fieldType: "textarea", answer: "To help", description: null },
        { questionId: Q2, question: "Do you drive?", fieldType: "checkbox", answer: null, description: null },
      ],
    })
    // Latest event first; a registration whose event RLS hides is left out.
    expect(result.data.events.map((item) => item.registrationId)).toEqual(["r4", "r2", "r1", "r3"])
    expect(result.data.events[2]).toEqual({
      registrationId: "r1",
      registrationStatus: "registered",
      attendance: "attended",
      hours: 3,
      event: event("e1", "2026-10-01T14:00:00.000Z", 3),
    })
    // Only attended signups earn hours.
    expect(result.data.events.map((item) => item.hours)).toEqual([0, 0, 3, 1.5])
    expect(result.data.eventsAttended).toBe(2)
    expect(result.data.hours).toBe(4.5)
    expect(result.data.lastActive).toBe("2026-10-01T14:00:00+00:00")
    expect(result.data.signedWaivers).toEqual([])
    // Managers never see internal notes.
    expect(result.data.canManageNotes).toBe(false)
    expect(result.data.notes).toEqual([])
    expect(mockFrom).not.toHaveBeenCalledWith("application_note_entries")
    expect(result.data.skillOptions).toEqual(["Cooking", "Driving"])
    expect(mockRegistrations).toHaveBeenCalledWith("volunteer_id", VOLUNTEER_ID)
    expect(mockRpc).toHaveBeenCalledWith("volunteer_last_active", { target_volunteer_ids: [VOLUNTEER_ID] })
  })

  it("counts the hours staff credited instead of the event's length", async () => {
    staff()
    found()
    mockRegistrations.mockResolvedValue({
      data: [
        { id: "r1", status: "registered", attendance_status: "attended", hours: 1.25, event: event("e1", "2026-10-01T14:00:00.000Z", 3) },
        { id: "r2", status: "registered", attendance_status: "attended", hours: null, event: event("e2", "2026-10-15T14:00:00.000Z", 2) },
      ],
      error: null,
    })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result).toMatchObject({ ok: true, data: { hours: 3.25 } })
    expect(result.ok && result.data.events.map((item) => item.hours)).toEqual([2, 1.25])
  })

  it("reads Never as no last active date", async () => {
    staff()
    found()
    mockRpc.mockResolvedValue({ data: [{ volunteer_id: VOLUNTEER_ID, last_active: null }], error: null })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result).toMatchObject({ ok: true, data: { lastActive: null } })
  })

  it("returns the resume's own name and size, the signed waivers, and each question's helper text", async () => {
    staff()
    found()
    mockApplication.mockResolvedValue({
      data: {
        id: "app-1",
        status: "pending",
        applicant_message: null,
        submitted_at: "2026-11-02T00:00:00Z",
        reviewed_at: null,
        resume_path: "v1/resume.pdf",
        resume_file_name: "myresume.pdf",
        resume_file_size: 2048,
        questions: [{ id: Q1, field_name: "Why us?", field_type: "textarea", options: [], required: true }],
        responses: { [Q1]: "To help" },
      },
      error: null,
    })
    mockDescriptions.mockResolvedValue({ data: [{ id: Q1, description: "This will not affect your application." }], error: null })
    mockWaivers.mockResolvedValue({
      data: [
        {
          id: "w1",
          file_name: "agreement.pdf",
          file_size: 1000,
          uploaded_at: "2026-11-02T00:00:00Z",
          storage_path: "v1/a.pdf",
          event: null,
        },
      ],
      error: null,
    })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result.ok && result.data.latestApplication).toMatchObject({
      resumeFile: { name: "myresume.pdf", size: 2048 },
      answers: [{ questionId: Q1, description: "This will not affect your application." }],
    })
    expect(result.ok && result.data.signedWaivers).toEqual([
      { id: "w1", fileName: "agreement.pdf", fileSize: 1000, uploadedAt: "2026-11-02T00:00:00Z", eventTitle: null, isImage: false },
    ])
  })

  it("gives admins the latest application's internal notes", async () => {
    staff("admin")
    found()
    mockNoteEntries.mockResolvedValue({
      data: [
        {
          id: "n1",
          body: "Called their reference",
          created_at: "2026-11-04T20:40:00Z",
          author_id: "user-1",
          author: { first_name: "Amy", last_name: "Wang" },
        },
      ],
      error: null,
    })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result).toMatchObject({
      ok: true,
      data: {
        canManageNotes: true,
        notes: [{ id: "n1", body: "Called their reference", authorName: "Amy Wang", isOwn: true, legacy: false }],
      },
    })
  })

  it("never gives an admin the notes on their own application", async () => {
    staff("admin")
    found()
    mockVolunteer.mockResolvedValue({ data: { ...volunteerRow, user_id: "user-1" }, error: null })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result).toMatchObject({ ok: true, data: { canManageNotes: false, notes: [] } })
    expect(mockFrom).not.toHaveBeenCalledWith("application_note_entries")
  })

  it("labels an application saved before question snapshots with today's questions", async () => {
    staff()
    found()
    mockApplication.mockResolvedValue({
      data: {
        id: "app-1",
        status: "pending",
        applicant_message: null,
        submitted_at: "2026-11-02T00:00:00Z",
        reviewed_at: null,
        resume_path: null,
        questions: [],
        responses: { [Q1]: "To help" },
      },
      error: null,
    })
    mockCustomFields.mockResolvedValue({ data: [{ id: Q1, field_name: "Why us (today)?", field_type: "textarea" }], error: null })
    mockDescriptions.mockResolvedValue({ data: [{ id: Q1, description: null }], error: null })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result.ok && result.data.latestApplication).toMatchObject({
      hasResume: false,
      answers: [{ questionId: Q1, question: "Why us (today)?", fieldType: "textarea", answer: "To help" }],
    })
  })

  it("handles a volunteer with no application, signups, or organization", async () => {
    staff("admin")
    mockVolunteer.mockResolvedValue({ data: { ...volunteerRow, organization_id: null, user: null }, error: null })
    mockApplication.mockResolvedValue({ data: null, error: null })
    mockRegistrations.mockResolvedValue({ data: [], error: null })

    const result = await getVolunteerDetails(VOLUNTEER_ID)

    expect(result).toMatchObject({
      ok: true,
      data: {
        user: null,
        latestApplication: null,
        events: [],
        eventsAttended: 0,
        hours: 0,
        skillOptions: [],
        canManageNotes: false,
        notes: [],
      },
    })
    expect(mockFrom).not.toHaveBeenCalledWith("organizations")
  })

  it("returns not-found when RLS hides the volunteer", async () => {
    staff()
    mockVolunteer.mockResolvedValue({ data: null, error: null })

    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockFrom).not.toHaveBeenCalledWith("applications")
  })

  it("returns not-found for a malformed id without querying", async () => {
    staff()

    await expect(getVolunteerDetails("not-an-id")).resolves.toEqual({ ok: false, error: { type: "not-found" } })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("is forbidden for volunteers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
    mockGetUserRole.mockResolvedValue("volunteer")

    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it("is forbidden when the role lookup fails", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } })
    mockGetUserRole.mockResolvedValue(null)

    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toEqual({ ok: false, error: { type: "forbidden" } })
  })

  it("returns unauthenticated without a session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toEqual({ ok: false, error: { type: "unauthenticated" } })
    expect(mockGetUserRole).not.toHaveBeenCalled()
  })

  it("returns backend errors from any query", async () => {
    staff()
    found()
    mockRegistrations.mockResolvedValue({ data: null, error: { message: "boom" } })

    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })

  it("returns a failed last active lookup or waiver read as a backend error", async () => {
    staff()
    found()
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } })
    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toMatchObject({ ok: false, error: { type: "backend" } })

    mockRpc.mockResolvedValue({ data: [], error: null })
    mockWaivers.mockResolvedValue({ data: null, error: { message: "boom" } })
    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toMatchObject({ ok: false, error: { type: "backend" } })
  })

  it("returns backend errors from the volunteer query", async () => {
    staff()
    mockVolunteer.mockResolvedValue({ data: null, error: { message: "down" } })

    await expect(getVolunteerDetails(VOLUNTEER_ID)).resolves.toEqual({
      ok: false,
      error: { type: "backend", message: "Something went wrong. Please try again." },
    })
  })
})
