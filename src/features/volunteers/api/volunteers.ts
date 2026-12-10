import { z } from "zod"

import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"
import type { Result } from "@/lib/result"

import { availabilitySchema, parseDateOfBirth, stepOneSchema } from "../schemas/volunteerSchema"

// Basic Info (phone, location, date of birth) and Availability, as the wizard checked them.
const profileSchema = stepOneSchema.extend(availabilitySchema.shape)

export type VolunteerOnboardingError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "backend"; message: string }

export type VolunteerOnboardingResult<T> = Result<T, VolunteerOnboardingError>

function validationError(fieldErrors: Record<string, string[]>): VolunteerOnboardingError {
  return { type: "validation", fieldErrors }
}

/**
 * Plain server-side function — not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Writes the wizard's first two steps (Basic Info, Availability) to
 * `public.volunteers` (phone, location, date_of_birth) and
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
 * - Consent is not written here. The volunteer only sees the terms on the
 *   wizard's last step, so `submitVolunteerApplication` records it at submit.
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

  const { supabase, user } = await getSession()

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
      date_of_birth: parseDateOfBirth(payload.dateOfBirth),
    })
    .select("id")
    .single()

  if (volunteersError) {
    return { ok: false, error: backendError("volunteers/volunteers", volunteersError) }
  }

  const { error: availabilityError } = await supabase.from("volunteer_availability").insert(
    payload.availability.map((slot) => ({ volunteer_id: volunteer.id, weekday: slot.weekday, shift: slot.shift }))
  )

  if (availabilityError) {
    return { ok: false, error: backendError("volunteers/volunteers", availabilityError) }
  }

  return { ok: true, data: { id: volunteer.id } }
}
