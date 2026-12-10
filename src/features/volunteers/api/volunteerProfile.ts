import { z } from "zod"

import { getSession } from "@/lib/supabase/session"

import {
  availabilitySchema,
  dateOfBirthSchema,
  parseDateOfBirth,
  personalDetailsSchema,
  volunteerProfileUpdateSchema,
  type VolunteerProfileUpdate,
} from "../schemas/volunteerSchema"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"

export type { VolunteerProfileUpdate }

export type VolunteerProfileError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type VolunteerProfileResult<T> = Result<T, VolunteerProfileError>

/** The day x shift grid as the database functions take it: a JSON list of { weekday, shift }. */
function toAvailability(slots: VolunteerProfileUpdate["availability"]) {
  return slots.map(({ weekday, shift }) => ({ weekday, shift }))
}

function toProfileArgs(volunteerId: string, payload: VolunteerProfileUpdate) {
  return {
    target_volunteer_id: volunteerId,
    new_phone: payload.phone,
    new_location: payload.location,
    new_skills: payload.skills,
    new_availability: toAvailability(payload.availability),
    // A contact left blank is left out, which the database stores as none.
    new_emergency_contact_name: payload.emergencyContactName || undefined,
    new_emergency_contact_phone: payload.emergencyContactPhone || undefined,
    new_emergency_contact_relationship: payload.emergencyContactRelationship || undefined,
  }
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Updates an existing volunteer's phone, location, availability (the day x
 * shift grid in public.volunteer_availability, a separate table - replaced
 * wholesale, not diffed), skills, and emergency contact, in one database
 * call (public.update_volunteer_profile): the profile and its availability
 * are saved together or not at all, so a failed save never leaves the
 * volunteer without availability. Never touches `status` or
 * `consent_accepted_at`:
 * - `status` isn't even in the API's column grant for this table (see
 *   supabase/migrations/20261104002935_access_control.sql) - status changes
 *   only through FOR-78, never through this function, for either caller.
 * - `consent_accepted_at` is stamped once at onboarding
 *   (submitVolunteerOnboarding) and never re-sent here. Leaving it out of
 *   the update payload entirely means `guard_volunteer_consent` sees the
 *   same value on both sides of the row and leaves it untouched - there's
 *   no "re-consent on every profile save" path to guard against because
 *   this function never offers one.
 * - Name (`users.first_name`/`last_name`, set at signup) and email aren't
 *   editable through this table at all.
 *
 * `updateVolunteerProfile` takes an explicit `volunteerId` so the same
 * function serves both callers the RLS policy "volunteers: update self,
 * staff update own org" allows: the volunteer themself, or staff editing
 * someone in their organization. The database function runs as the caller,
 * so RLS decides who may actually touch which row - a `volunteerId` that
 * isn't the caller's own and isn't in their organization comes back as
 * `not-found`, not a thrown error, so this never reveals whether the row
 * exists elsewhere.
 */
export async function updateVolunteerProfile(
  volunteerId: string,
  input: unknown
): Promise<VolunteerProfileResult<{ id: string }>> {
  const parsed = volunteerProfileUpdateSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  // A malformed id can't match anyone. Checked here so Postgres's own
  // complaint about it never travels back to the browser.
  if (!z.guid().safeParse(volunteerId).success) return { ok: false, error: { type: "not-found" } }

  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  // Null when RLS hides the row: nothing was saved, availability included.
  const { data: savedId, error } = await supabase.rpc("update_volunteer_profile", toProfileArgs(volunteerId, parsed.data))

  if (error) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", error) }
  }
  if (!savedId) {
    return { ok: false, error: { type: "not-found" } }
  }

  return { ok: true, data: { id: savedId } }
}

/** Convenience for the common case: a volunteer updating their own profile. */
export async function updateMyVolunteerProfile(
  input: unknown
): Promise<VolunteerProfileResult<{ id: string }>> {
  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data: volunteer, error: volunteerError } = await supabase
    .from("volunteers")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (volunteerError) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", volunteerError) }
  }
  if (!volunteer) {
    return { ok: false, error: { type: "no-profile" } }
  }

  return updateVolunteerProfile(volunteer.id, input)
}

// Date of birth is optional here: the wizard always sends it, but My Profile
// also saves through this function and has no date of birth field.
const onboardingDetailsSchema = personalDetailsSchema
  .extend(availabilitySchema.shape)
  .extend(dateOfBirthSchema.partial().shape)

/**
 * The onboarding wizard's first two steps for someone who already has a
 * profile: a returning visitor, or a volunteer applying again. Only phone,
 * location, date of birth (when given) and availability - the wizard never
 * asks for skills or an emergency contact, so those are left as they are
 * (updateVolunteerProfile would require them). One database call
 * (public.update_my_onboarding_details), so the details and the availability
 * are saved together or not at all.
 */
export async function updateMyOnboardingDetails(input: unknown): Promise<VolunteerProfileResult<{ id: string }>> {
  const parsed = onboardingDetailsSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  // Left out, the date of birth keeps its stored value.
  const dateOfBirth = parsed.data.dateOfBirth ? parseDateOfBirth(parsed.data.dateOfBirth) : null
  const { data: savedId, error } = await supabase.rpc("update_my_onboarding_details", {
    new_phone: parsed.data.phone,
    new_location: parsed.data.location,
    new_availability: toAvailability(parsed.data.availability),
    ...(dateOfBirth ? { new_date_of_birth: dateOfBirth } : {}),
  })

  if (error) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", error) }
  }
  if (!savedId) {
    return { ok: false, error: { type: "no-profile" } }
  }

  return { ok: true, data: { id: savedId } }
}
