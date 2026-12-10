import { z } from "zod"

import { getUserRole } from "@/features/auth"
import {
  readNoteThread,
  readSignedWaivers,
  resumeFileOf,
  type ApplicationNoteEntry,
  type ResumeFile,
  type SignedWaiverDocument,
} from "@/features/crm"
import type { VolunteerAvailabilitySlot } from "@/lib/adapters"
import {
  answeredQuestionIds,
  labelAnswers,
  questionSnapshot,
  responsesObject,
  withQuestionDescriptions,
  type ApplicationAnswer,
} from "@/lib/applicationAnswers"
import { creditedHours } from "@/lib/hours"
import type { Enums, Tables } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"

export type VolunteerDetailsError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type VolunteerDetailsResult<T> = Result<T, VolunteerDetailsError>

export interface VolunteerLatestApplication {
  id: string
  status: Enums<"volunteer_status">
  applicantMessage: string | null
  submittedAt: string
  reviewedAt: string | null
  hasResume: boolean
  /** The resume's own name and size, when they were kept. */
  resumeFile: ResumeFile | null
  /** The answers, labelled with the questions as they were asked, with each question's helper text. */
  answers: ApplicationAnswer[]
}

export interface VolunteerEventHistoryItem {
  registrationId: string
  registrationStatus: Enums<"registration_status">
  attendance: "attended" | "no_show" | null
  /** Hours this signup earned (src/lib/hours.ts): staff's figure, else the event's length; 0 unless attended. */
  hours: number
  event: Pick<Tables<"events">, "id" | "title" | "starts_at" | "ends_at" | "status">
}

export interface VolunteerDetails {
  volunteer: Tables<"volunteers"> & { availability: VolunteerAvailabilitySlot[] }
  /** Null only if RLS hides the user row. */
  user: Pick<Tables<"users">, "id" | "first_name" | "last_name" | "email"> | null
  latestApplication: VolunteerLatestApplication | null
  /** Every registration, latest event first. */
  events: VolunteerEventHistoryItem[]
  eventsAttended: number
  /** Total volunteer hours: each attended signup's credited hours (src/lib/hours.ts). */
  hours: number
  /** The start of the latest event they attended; null if they haven't attended one. */
  lastActive: string | null
  /** Waivers they signed and uploaded, newest first. */
  signedWaivers: SignedWaiverDocument[]
  /** The caller can read and add internal notes on the latest application (admins, not on their own). */
  canManageNotes: boolean
  /** The latest application's internal notes, newest first. Empty unless canManageNotes. */
  notes: ApplicationNoteEntry[]
  /** The organization's skill list, to pick from when editing. */
  skillOptions: string[]
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

function settingsSkills(settings: unknown): string[] {
  return typeof settings === "object" && settings !== null && !Array.isArray(settings)
    ? textList((settings as Record<string, unknown>).skills)
    : []
}

function attendance(value: string | null): VolunteerEventHistoryItem["attendance"] {
  return value === "attended" || value === "no_show" ? value : null
}

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager). One volunteer in the caller's
 * organization with their name, latest application, documents, event
 * history, hours and last active date, and for admins the latest
 * application's internal notes. Hours follow creditedHours (staff's figure,
 * else the event's length). RLS scopes every read to the caller's
 * organization, so a volunteer elsewhere reads as not found.
 */
export async function getVolunteerDetails(
  volunteerId: string
): Promise<VolunteerDetailsResult<VolunteerDetails>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  // guid, not uuid: Postgres accepts ids that aren't RFC 4122 variants.
  if (!z.guid().safeParse(volunteerId).success) return { ok: false, error: { type: "not-found" } }

  const { data: row, error: volunteerError } = await supabase
    .from("volunteers")
    .select("*, user:users(id, first_name, last_name, email), availability:volunteer_availability(weekday, shift)")
    .eq("id", volunteerId)
    .maybeSingle()
  if (volunteerError) return { ok: false, error: backendError("volunteers/volunteerDetails", volunteerError) }
  if (!row) return { ok: false, error: { type: "not-found" } }

  const { user: volunteerUser, ...volunteer } = row

  const [applicationResult, registrationsResult, organizationResult, lastActiveResult, waiversResult] = await Promise.all([
    supabase
      .from("applications")
      .select(
        "id, status, applicant_message, submitted_at, reviewed_at, resume_path, resume_file_name, resume_file_size, questions, responses"
      )
      .eq("volunteer_id", volunteerId)
      .order("submitted_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("registrations")
      .select("id, status, attendance_status, hours, event:events(id, title, starts_at, ends_at, status)")
      .eq("volunteer_id", volunteerId),
    volunteer.organization_id
      ? supabase.from("organizations").select("settings").eq("id", volunteer.organization_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.rpc("volunteer_last_active", { target_volunteer_ids: [volunteerId] }),
    readSignedWaivers(supabase, volunteerId),
  ])

  const failed = applicationResult.error ?? registrationsResult.error ?? organizationResult.error ?? lastActiveResult.error
  if (failed) return { ok: false, error: backendError("volunteers/volunteerDetails", failed) }
  if (!waiversResult.ok) return waiversResult

  const application = applicationResult.data
  let answers: ApplicationAnswer[] = []
  if (application) {
    const responses = responsesObject(application.responses)
    let questions = questionSnapshot(application.questions)
    const answeredIds = answeredQuestionIds(responses)
    // Saved before applications kept a snapshot of their questions: label the
    // answers with the questions as they are now.
    if (questions.length === 0 && answeredIds.length > 0) {
      const { data, error } = await supabase
        .from("custom_fields")
        .select("id, field_name, field_type")
        .in("id", answeredIds)
        .eq("entity_type", "application")
        .order("position")
        .order("id")
      if (error) return { ok: false, error: backendError("volunteers/volunteerDetails", error) }
      questions = data ?? []
    }
    answers = labelAnswers(questions, responses)
    // The snapshot keeps no helper text; it comes from the questions as they are now.
    if (answers.length > 0) {
      const { data, error } = await supabase
        .from("custom_fields")
        .select("id, description")
        .in(
          "id",
          answers.map((answer) => answer.questionId)
        )
      if (error) return { ok: false, error: backendError("volunteers/volunteerDetails", error) }
      answers = withQuestionDescriptions(answers, data ?? [])
    }
  }

  // Notes are admin-only, and never on the admin's own application.
  const canManageNotes = role === "admin" && volunteer.user_id !== user.id && application !== null
  let notes: ApplicationNoteEntry[] = []
  if (canManageNotes && application) {
    const thread = await readNoteThread(supabase, application.id, user.id)
    if (!thread.ok) return thread
    notes = thread.data
  }

  const events: VolunteerEventHistoryItem[] = (registrationsResult.data ?? [])
    .flatMap((registration) =>
      registration.event
        ? [
            {
              registrationId: registration.id,
              registrationStatus: registration.status,
              attendance: attendance(registration.attendance_status),
              hours: creditedHours({ ...registration.event, hours: registration.hours, attendance_status: registration.attendance_status }),
              event: registration.event,
            },
          ]
        : []
    )
    // Compared as times: the same instant can be written with different offsets.
    .sort((a, b) => Date.parse(b.event.starts_at) - Date.parse(a.event.starts_at))

  // Only a signup that is still registered and was marked attended counts.
  // The database refuses attendance on a cancelled signup; this says so here too.
  const attended = events.filter((item) => item.registrationStatus === "registered" && item.attendance === "attended")
  const hours = attended.reduce((total, item) => total + item.hours, 0)

  return {
    ok: true,
    data: {
      volunteer,
      user: volunteerUser,
      latestApplication: application
        ? {
            id: application.id,
            status: application.status,
            applicantMessage: application.applicant_message,
            submittedAt: application.submitted_at,
            reviewedAt: application.reviewed_at,
            hasResume: Boolean(application.resume_path),
            resumeFile: application.resume_path ? resumeFileOf(application) : null,
            answers,
          }
        : null,
      events,
      eventsAttended: attended.length,
      hours,
      lastActive: lastActiveResult.data?.[0]?.last_active ?? null,
      signedWaivers: waiversResult.data,
      canManageNotes,
      notes,
      skillOptions: settingsSkills(organizationResult.data?.settings),
    },
  }
}
