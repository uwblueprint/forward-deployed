import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"
import type { CustomField } from "@/lib/customFieldAnswers"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { RLS_VIOLATION, UNIQUE_VIOLATION } from "@/lib/pg-errors"

import { consentSchema, resumeFileSchema, resumeSchema } from "../schemas/volunteerSchema"
import { recordOrganizationWaiver } from "./onboardingWaiver"

export type VolunteerApplicationError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "duplicate" }
  | { type: "not-eligible" }
  | { type: "backend"; message: string }

export type VolunteerApplicationResult<T> = Result<T, VolunteerApplicationError>

/** A submitted application. Approved straight away when the organization accepts applications automatically. */
export interface SubmittedApplication {
  id: string
  status: "pending" | "approved" | "rejected"
}

// Postgres SQLSTATEs the applications RLS/unique-index layer can raise here
// (see supabase/migrations/20261027220355_create_tables.sql,
// .../20261104002935_access_control.sql, and .../20261111034139_org_config.sql):
// - 23505 unique_violation: applications_one_pending_per_volunteer already
//   has an open (pending) row for this volunteer.
// - 42501 insufficient_privilege: the "applications: volunteers apply" RLS
//   check failed - the only way that happens for a self-submitted insert is
//   is_approved_volunteer() being true (an approved volunteer must wait to
//   be reviewed again, not reapply).
// - 22023 invalid_parameter_value: the database's answer check refused an
//   answer. It applies the same rules as the check below, so this only
//   happens if the organization's questions changed in between.
const INVALID_ANSWERS = "22023"

// The guard_volunteer_consent trigger sets the real time itself; this only has
// to be non-null to say "consent given now", so it does not use any clock.
const CONSENT_GIVEN_SIGNAL = new Date(0).toISOString()

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Persists a pending `public.applications` row for the current
 * authenticated user's existing volunteer profile (see docs/role-model.md,
 * "Applications and volunteer status"). This is deliberately separate from
 * `submitVolunteerOnboarding` (src/features/volunteers/api/volunteers.ts),
 * which creates the profile from the onboarding form - creating a profile and
 * applying are two distinct steps in the agreed model.
 *
 * `responses` are answers to the organization's application questions, keyed
 * by `custom_fields.id` - not the onboarding form, whose fields already live
 * on the volunteer profile. They're checked against the questions of the
 * volunteer's organization (the same ones the database checks), and answers
 * to anything else are dropped. Ownership and duplicate-submission protection
 * are not re-implemented here: the volunteer_id is always the caller's own
 * (never taken from input), and the database's RLS check plus the
 * `applications_one_pending_per_volunteer` partial unique index are the
 * single atomic source of truth for "is this caller allowed to apply" and
 * "do they already have an open application." This function only translates
 * those outcomes into a typed result for the caller.
 *
 * `resumePath` is the storage path of a resume already uploaded to the
 * `resumes` bucket - upload first, then submit the resulting path. Required,
 * per the frozen onboarding design (FOR-105).
 *
 * `agreedToTerms` is the confirm checkbox on the wizard's last step. Consent is
 * recorded here, at submit, and not when the profile row is first saved: that
 * happens two steps earlier, before the volunteer has seen the terms.
 *
 * `resumeFile` is the original file name and size, so staff see what the
 * applicant attached rather than the stored file's random name. Optional (an
 * older draft may not have it), and only ever saved with `resumePath`.
 *
 * `signedWaiver` is `{ path, name }`: the applicant's signed copy of the
 * organization's waiver, uploaded through prepareSignedWaiverUpload.
 * Required when the organization has a waiver, and recorded (with no event)
 * before the application; ignored when it has none.
 *
 * The result carries the application's status as the database left it: an
 * organization that accepts applications automatically approves a first
 * application as it is inserted, so it is read back after the insert.
 */
export async function submitVolunteerApplication(
  responses: unknown = {},
  resumePath?: unknown,
  agreedToTerms?: unknown,
  resumeFile?: unknown,
  signedWaiver?: unknown
): Promise<VolunteerApplicationResult<SubmittedApplication>> {
  const parsedConsent = consentSchema.safeParse({ agreedToTerms })
  if (!parsedConsent.success) {
    return {
      ok: false,
      error: { type: "validation", fieldErrors: { agreedToTerms: ["You must accept the terms to continue"] } },
    }
  }

  const parsedResume = resumeSchema.safeParse({ resumePath })
  if (!parsedResume.success) {
    return { ok: false, error: { type: "validation", fieldErrors: { resumePath: ["Attach your resume as a PDF"] } } }
  }

  const parsedFile = resumeFile == null ? null : resumeFileSchema.safeParse(resumeFile)
  if (parsedFile && !parsedFile.success) {
    const issue = parsedFile.error.issues[0]?.message ?? "Attach your resume again"
    return { ok: false, error: { type: "validation", fieldErrors: { resumeFile: [issue] } } }
  }
  const fileColumns = parsedFile
    ? { resume_file_name: parsedFile.data.name, resume_file_size: parsedFile.data.size }
    : {}

  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data: volunteer, error: volunteerError } = await supabase
    .from("volunteers")
    .select("id, organization_id, consent_accepted_at")
    .eq("user_id", user.id)
    .maybeSingle()

  if (volunteerError) {
    return { ok: false, error: backendError("volunteers/applications", volunteerError) }
  }
  if (!volunteer) {
    return { ok: false, error: { type: "no-profile" } }
  }

  // A profile saved before its owner joined an organization has no questions to answer, and no waiver.
  let fields: CustomField[] = []
  let hasWaiver = false
  if (volunteer.organization_id) {
    const [fieldsResult, organizationResult] = await Promise.all([
      supabase
        .from("custom_fields")
        .select("*")
        .eq("organization_id", volunteer.organization_id)
        .eq("entity_type", "application")
        .is("event_id", null),
      supabase.from("organizations").select("waiver_path").eq("id", volunteer.organization_id).maybeSingle(),
    ])

    const readError = fieldsResult.error ?? organizationResult.error
    if (readError) {
      return { ok: false, error: backendError("volunteers/applications", readError) }
    }
    fields = fieldsResult.data ?? []
    hasWaiver = Boolean(organizationResult.data?.waiver_path)
  }

  const validated = validateCustomFieldAnswers(fields, responses)
  if (!validated.ok) {
    return { ok: false, error: { type: "validation", fieldErrors: validated.fieldErrors } }
  }

  if (hasWaiver) {
    if (signedWaiver == null) {
      return { ok: false, error: { type: "validation", fieldErrors: { waiver: ["Attach the signed waiver"] } } }
    }
    const recorded = await recordOrganizationWaiver(supabase, volunteer.id, signedWaiver)
    if (!recorded.ok) return recorded
  }

  if (!volunteer.consent_accepted_at) {
    const { error: consentError } = await supabase
      .from("volunteers")
      .update({ consent_accepted_at: CONSENT_GIVEN_SIGNAL })
      .eq("id", volunteer.id)

    if (consentError) {
      return { ok: false, error: backendError("volunteers/applications", consentError) }
    }
  }

  const { data: application, error: applicationError } = await supabase
    .from("applications")
    .insert({
      volunteer_id: volunteer.id,
      responses: validated.data,
      resume_path: parsedResume.data.resumePath,
      ...fileColumns,
    })
    .select("id")
    .single()

  if (applicationError) {
    if (applicationError.code === UNIQUE_VIOLATION) {
      return { ok: false, error: { type: "duplicate" } }
    }
    if (applicationError.code === RLS_VIOLATION) {
      return { ok: false, error: { type: "not-eligible" } }
    }
    if (applicationError.code === INVALID_ANSWERS) {
      return { ok: false, error: { type: "validation", fieldErrors: { answers: [applicationError.message] } } }
    }
    return { ok: false, error: backendError("volunteers/applications", applicationError) }
  }

  // Auto-accept approves in the same transaction, after the row is returned: read it back.
  const { data: saved, error: readBackError } = await supabase
    .from("applications")
    .select("status")
    .eq("id", application.id)
    .maybeSingle()
  if (readBackError) console.error("[volunteers/applications] couldn't read the new application back", readBackError)

  return { ok: true, data: { id: application.id, status: saved?.status ?? "pending" } }
}
