import { z } from "zod"

import type { VolunteerWithUser } from "@/lib/adapters"
import { readApplicationAnswers, type ApplicationAnswer } from "@/lib/applicationAnswers"
import type { Enums, Tables } from "@/lib/supabase/database.types"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { staffSession } from "@/lib/staff-session"
import { allRows } from "@/lib/supabase/all-rows"

import { readSignedWaivers, resumeFileOf, type ResumeFile, type SignedWaiverDocument } from "./applicantDocuments"
import { readNoteThread, type ApplicationNoteEntry } from "./applicationNoteEntries"

type ApplicationStatus = Enums<"volunteer_status">
type Person = Pick<Tables<"users">, "first_name" | "last_name" | "email">

export type ApplicationReviewError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type ApplicationReviewResult<T> = Result<T, ApplicationReviewError>

export type { ApplicationAnswer }

/** One row of the review queue: a volunteer's latest application. */
export interface ApplicationSummary {
  id: string
  status: ApplicationStatus
  submittedAt: string
  reviewedAt: string | null
  volunteerId: string
  /** Null only if RLS hides the user row. */
  applicant: Person | null
  /** The caller's own application, which they can't decide. */
  isOwn: boolean
}

export interface PastApplication {
  id: string
  status: ApplicationStatus
  submittedAt: string
  applicantMessage: string | null
}

export interface ApplicationReview {
  id: string
  status: ApplicationStatus
  submittedAt: string
  reviewedAt: string | null
  reviewer: Pick<Tables<"users">, "first_name" | "last_name"> | null
  applicantMessage: string | null
  /** The caller's own application. Nobody reviews or annotates their own. */
  isOwn: boolean
  /** Only the latest application can be decided. */
  isLatest: boolean
  /** The volunteer's latest application, when this one isn't it. */
  latestApplicationId: string | null
  answers: ApplicationAnswer[]
  /** A resume was submitted with this application. Open it at the application's /resume address. */
  hasResume: boolean
  /** The resume's own name and size, when the applicant's browser sent them. */
  resumeFile: ResumeFile | null
  /** Waivers the volunteer has signed, newest first. */
  signedWaivers: SignedWaiverDocument[]
  /** The caller can read and write internal notes (admins only, never on their own application). */
  canManageNote: boolean
  /** The old single note (application_notes), which a decision's note replaces. Always null for managers. */
  note: string | null
  /** The internal notes thread, newest first, the old note among them. Empty for managers. */
  notes: ApplicationNoteEntry[]
  volunteer: VolunteerWithUser
  /** The volunteer's other applications, newest first. */
  otherApplications: PastApplication[]
}

const REVIEW_COLUMNS =
  "id, status, submitted_at, reviewed_at, applicant_message, questions, responses, resume_path, resume_file_name, resume_file_size, volunteer_id, reviewer:users!applications_reviewed_by_fkey(first_name, last_name), volunteer:volunteers(*, user:users(first_name, last_name, email), availability:volunteer_availability(weekday, shift))"

// Same order as private.sync_volunteer_status: latest by submitted_at, then id.
function newestFirst<T extends { submitted_at: string; id: string }>(a: T, b: T) {
  const byTime = Date.parse(b.submitted_at) - Date.parse(a.submitted_at)
  if (byTime !== 0) return byTime
  return a.id < b.id ? 1 : -1
}

const STATUS_ORDER: Record<ApplicationStatus, number> = { pending: 0, rejected: 1, approved: 1 }

/**
 * Plain server-side functions - not Server Actions. Call them from a Server
 * Component, Server Action, or Route Handler; do not add "use server" here.
 *
 * The review queue for admins and managers: each volunteer's latest
 * application, pending first (oldest first, so nobody waits longest), then
 * decided ones, most recently submitted first. Older applications from the
 * same volunteer are on the detail page. RLS scopes rows to the caller's
 * organization.
 */
export async function listApplications(): Promise<ApplicationReviewResult<ApplicationSummary[]>> {
  const session = await staffSession()
  if (!session.ok) return session

  // Every page: stopping at the first would silently drop the oldest
  // applications, the ones waiting longest.
  const { data, error } = await allRows((from, to) =>
    session.supabase
      .from("applications")
      .select(
        "id, status, submitted_at, reviewed_at, volunteer_id, volunteer:volunteers(user_id, user:users(first_name, last_name, email))"
      )
      .order("submitted_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to)
  )
  if (error) return { ok: false, error: backendError("crm/applicationReview", error) }

  const latest = new Map<string, (typeof data)[number]>()
  for (const row of [...data].sort(newestFirst)) {
    if (!latest.has(row.volunteer_id)) latest.set(row.volunteer_id, row)
  }

  const summaries = [...latest.values()].map((row) => ({
    id: row.id,
    status: row.status,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
    volunteerId: row.volunteer_id,
    applicant: row.volunteer?.user ?? null,
    isOwn: row.volunteer?.user_id === session.user.id,
  }))

  summaries.sort((a, b) => {
    const byStatus = STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    if (byStatus !== 0) return byStatus
    // Compared as times: the same instant can be written with different offsets or precision.
    const byTime = Date.parse(a.submittedAt) - Date.parse(b.submittedAt)
    return a.status === "pending" ? byTime : -byTime
  })

  return { ok: true, data: summaries }
}

/**
 * One application with everything a reviewer needs: the volunteer's
 * profile, their answers labelled with the questions as they were asked,
 * their other applications, and, for admins only, the internal note.
 * Another organization's application reads as not found.
 */
export async function getApplicationReview(
  applicationId: string
): Promise<ApplicationReviewResult<ApplicationReview>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase, role, user } = session

  // guid, not uuid: Postgres accepts ids that aren't RFC 4122 variants.
  if (!z.guid().safeParse(applicationId).success) return { ok: false, error: { type: "not-found" } }

  const { data: application, error } = await supabase
    .from("applications")
    .select(REVIEW_COLUMNS)
    .eq("id", applicationId)
    .maybeSingle()

  if (error) return { ok: false, error: backendError("crm/applicationReview", error) }
  if (!application || !application.volunteer) return { ok: false, error: { type: "not-found" } }

  const isOwn = application.volunteer.user_id === user.id
  const canManageNote = role === "admin" && !isOwn

  const [siblings, answers, waivers, thread] = await Promise.all([
    supabase
      .from("applications")
      .select("id, status, submitted_at, applicant_message")
      .eq("volunteer_id", application.volunteer_id),
    readApplicationAnswers(supabase, application, "crm/applicationReview"),
    readSignedWaivers(supabase, application.volunteer_id),
    canManageNote ? readNoteThread(supabase, application.id, user.id) : Promise.resolve({ ok: true as const, data: [] }),
  ])

  if (siblings.error) return { ok: false, error: backendError("crm/applicationReview", siblings.error) }
  if (!answers.ok) return answers
  if (!waivers.ok) return waivers
  if (!thread.ok) return thread

  const ordered = [...(siblings.data ?? [])].sort(newestFirst)
  const latestId = ordered[0]?.id ?? application.id

  return {
    ok: true,
    data: {
      id: application.id,
      status: application.status,
      submittedAt: application.submitted_at,
      reviewedAt: application.reviewed_at,
      reviewer: application.reviewer,
      applicantMessage: application.applicant_message,
      isOwn,
      isLatest: latestId === application.id,
      latestApplicationId: latestId === application.id ? null : latestId,
      answers: answers.data,
      hasResume: Boolean(application.resume_path),
      resumeFile: application.resume_path ? resumeFileOf(application) : null,
      signedWaivers: waivers.data,
      canManageNote,
      // The single note from before the thread, which a decision's "Internal note" still replaces.
      note: thread.data.find((entry) => entry.legacy)?.body ?? null,
      notes: thread.data,
      volunteer: application.volunteer,
      otherApplications: ordered
        .filter((a) => a.id !== application.id)
        .map((a) => ({
          id: a.id,
          status: a.status,
          submittedAt: a.submitted_at,
          applicantMessage: a.applicant_message,
        })),
    },
  }
}

/** Long enough to follow the redirect, short enough that a copied link is soon useless. */
const RESUME_LINK_SECONDS = 60

/**
 * A short-lived link to the resume submitted with an application, for staff
 * of the applicant's organization. RLS decides both reads: an application or
 * a file outside the caller's organization is simply not found. Also not
 * found: an application with no resume, or one whose file is missing.
 */
export async function getApplicationResumeUrl(applicationId: string): Promise<ApplicationReviewResult<string>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  if (!z.guid().safeParse(applicationId).success) return { ok: false, error: { type: "not-found" } }

  const { data: application, error } = await supabase
    .from("applications")
    .select("resume_path")
    .eq("id", applicationId)
    .maybeSingle()

  if (error) return { ok: false, error: backendError("crm/applicationReview", error) }
  if (!application?.resume_path) return { ok: false, error: { type: "not-found" } }

  const { data: link } = await supabase.storage
    .from("resumes")
    .createSignedUrl(application.resume_path, RESUME_LINK_SECONDS)
  if (!link?.signedUrl) return { ok: false, error: { type: "not-found" } }

  return { ok: true, data: link.signedUrl }
}

/**
 * The message a rejection sends when the reviewer writes none: the
 * organization's default, or null if it has none. Staff read it to show the
 * reviewer what the applicant will see.
 */
export async function getDefaultRejectionMessage(): Promise<ApplicationReviewResult<string | null>> {
  const session = await staffSession()
  if (!session.ok) return session

  // RLS returns only the caller's own organization.
  const { data, error } = await session.supabase
    .from("organizations")
    .select("default_rejection_message")
    .limit(1)
    .maybeSingle()

  if (error) return { ok: false, error: backendError("crm/applicationReview", error) }
  return { ok: true, data: data?.default_rejection_message ?? null }
}
