import type { Json } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import type { CustomField } from "@/lib/customFieldAnswers"
import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"

import { myVolunteerId } from "./common"

export type ApplicationQuestionsError =
  | { type: "unauthenticated" }
  | { type: "no-organization" }
  | { type: "backend"; message: string }

export type ApplicationAnswersError =
  | ApplicationQuestionsError
  | { type: "validation"; fieldErrors: Record<string, string[]> }

export type ApplicationStatusError =
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "backend"; message: string }

export type ApplicationQuestionsResult<T> = Result<T, ApplicationQuestionsError>

export type ApplicationAnswersResult<T> = Result<T, ApplicationAnswersError>

export type ApplicationStatusResult<T> = Result<T, ApplicationStatusError>

export interface ApplicationStatus {
  id: string
  status: "pending" | "approved" | "rejected"
  applicantMessage: string | null
  submittedAt: string
}

/**
 * Plain server-side functions - not Server Actions. Call them from a Server
 * Component or inside a Server Action; do not add "use server" to this file.
 *
 * `applications.responses` is keyed by `custom_fields.id`, so answers are
 * always checked against the caller's own organization's questions.
 */
export async function getApplicationQuestions(): Promise<ApplicationQuestionsResult<CustomField[]>> {
  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  // The caller's current organization, the same source private.current_org_id()
  // reads from (see docs/role-model.md) - not volunteers.organization_id,
  // which can lag behind or be null before someone joins an organization.
  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (membershipError) {
    return { ok: false, error: backendError("volunteers/applicationStatus", membershipError) }
  }
  if (!membership) {
    return { ok: false, error: { type: "no-organization" } }
  }

  const { data: fields, error: fieldsError } = await supabase
    .from("custom_fields")
    .select("*")
    .eq("organization_id", membership.organization_id)
    .eq("entity_type", "application")
    .is("event_id", null)
    .order("position")
    // Same tie-break as the questions snapshot the database saves with each answer.
    .order("id")

  if (fieldsError) {
    return { ok: false, error: backendError("volunteers/applicationStatus", fieldsError) }
  }

  return { ok: true, data: fields ?? [] }
}

/**
 * Validates a submitted application-answers payload against the caller's
 * organization's `application` custom fields. Doesn't write anything -
 * callers decide what to do with a validated payload (e.g. insert it as
 * `applications.responses`).
 */
export async function validateApplicationAnswers(
  responses: unknown
): Promise<ApplicationAnswersResult<Record<string, Json>>> {
  const questions = await getApplicationQuestions()
  if (!questions.ok) {
    return questions
  }

  const validated = validateCustomFieldAnswers(questions.data, responses)
  if (!validated.ok) {
    return { ok: false, error: { type: "validation", fieldErrors: validated.fieldErrors } }
  }

  return { ok: true, data: validated.data }
}

/**
 * The caller's own latest application (by `submitted_at`, matching
 * `private.sync_volunteer_status`'s "latest"), or `null` if they haven't
 * applied. `applicantMessage` is read back as the database resolved it (a
 * rejection without one gets the organization's default), never computed.
 *
 * There is deliberately no "update my application": volunteers can't edit a
 * submitted application (RLS and column grants), and reapplying after a
 * rejection always creates a new row.
 */
export async function getApplicationStatus(): Promise<ApplicationStatusResult<ApplicationStatus | null>> {
  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const volunteer = await myVolunteerId(supabase, user.id, "volunteers/applicationStatus")
  if (!volunteer.ok) return volunteer

  const { data: application, error: applicationError } = await supabase
    .from("applications")
    .select("id, status, applicant_message, submitted_at")
    .eq("volunteer_id", volunteer.data)
    .order("submitted_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (applicationError) {
    return { ok: false, error: backendError("volunteers/applicationStatus", applicationError) }
  }
  if (!application) {
    return { ok: true, data: null }
  }

  return {
    ok: true,
    data: {
      id: application.id,
      status: application.status,
      applicantMessage: application.applicant_message,
      submittedAt: application.submitted_at,
    },
  }
}
