import { z } from "zod"

import { createServerSupabaseClient } from "@/lib/supabase/server"

import { availabilitySchema, personalDetailsSchema } from "../schemas/volunteerSchema"

const profileSchema = personalDetailsSchema.merge(availabilitySchema)

export type VolunteerOnboardingError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "backend"; message: string }

export type VolunteerOnboardingResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: VolunteerOnboardingError }

function validationError(fieldErrors: Record<string, string[]>): VolunteerOnboardingError {
  return { type: "validation", fieldErrors }
}

function backendError(message: string): VolunteerOnboardingError {
  return { type: "backend", message }
}

// The guard_volunteer_consent trigger stamps the authoritative time itself
// on insert/update; this constant only needs to be non-null to signal
// "consent given now" and is never read back as the real timestamp, so it
// isn't derived from the client's clock.
const CONSENT_GIVEN_SIGNAL = new Date(0).toISOString()

/**
 * Plain server-side function — not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Writes the wizard's first two steps (Details, Availability) to
 * `public.volunteers` (phone, location, consent) and
 * `public.volunteer_availability` (one row per selected day x shift cell)
 * for the current authenticated user. Re-validates server-side via the same
 * schema the wizard already validated those two steps against - never trust
 * client validation alone.
 *
 * Called once the volunteer confirms Availability, before the wizard moves
 * on to Questions - the resume upload on that step needs an actual
 * `volunteer_id` to write under (see the `resumes` bucket's storage
 * policies), so the profile has to exist first. `resumePath` and the
 * application's custom question answers are collected afterward and belong
 * to `submitVolunteerApplication` (src/features/volunteers/api/applications.ts),
 * the separate "and apply" step.
 *
 * Skills and emergency contact aren't collected here either (FOR-105's
 * design replaced them with the organization's own configurable questions -
 * see volunteerSchema.ts) - only a later profile edit still offers them.
 *
 * Field mapping notes (see supabase/migrations/20261027220355_create_tables.sql,
 * .../20261104002935_access_control.sql, and
 * .../20261127021941_availability_grid_and_resume.sql):
 * - `agreedToTerms` (boolean) -> `consent_accepted_at` (timestamptz): the
 *   guard_volunteer_consent trigger stamps the authoritative time itself on
 *   insert/update, so any non-null timestamp here just signals "yes, now."
 * - `first_name`/`last_name` aren't written here at all: they're collected at
 *   registration (#19) and this form only displays them read-only. `email`
 *   isn't submitted either - it's mirrored onto `users.email` from
 *   `auth.users` by a DB trigger and isn't grantable to update through this
 *   form.
 */
export async function submitVolunteerOnboarding(
  input: unknown
): Promise<VolunteerOnboardingResult<{ id: string }>> {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: validationError(z.flattenError(parsed.error).fieldErrors) }
  }

  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const payload = parsed.data

  const { data: volunteer, error: volunteersError } = await supabase
    .from("volunteers")
    .insert({
      user_id: user.id,
      phone: payload.phone,
      location: payload.location,
      consent_accepted_at: CONSENT_GIVEN_SIGNAL,
    })
    .select("id")
    .single()

  if (volunteersError) {
    return { ok: false, error: backendError(volunteersError.message) }
  }

  const { error: availabilityError } = await supabase.from("volunteer_availability").insert(
    payload.availability.map((slot) => ({ volunteer_id: volunteer.id, weekday: slot.weekday, shift: slot.shift }))
  )

  if (availabilityError) {
    return { ok: false, error: backendError(availabilityError.message) }
  }

  return { ok: true, data: { id: volunteer.id } }
}
