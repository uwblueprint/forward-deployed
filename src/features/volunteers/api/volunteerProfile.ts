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

function toProfileColumns(payload: VolunteerProfileUpdate) {
  return {
    phone: payload.phone,
    location: payload.location,
    skills: payload.skills,
    // A contact left blank is stored as none.
    emergency_contact_name: payload.emergencyContactName || null,
    emergency_contact_phone: payload.emergencyContactPhone || null,
    emergency_contact_relationship: payload.emergencyContactRelationship || null,
  }
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Updates an existing volunteer's phone, location, availability (the day x
 * shift grid in public.volunteer_availability, a separate table - replaced
 * wholesale, not diffed), skills, and emergency contact. Never touches
 * `status` or `consent_accepted_at`:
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
 * someone in their organization. RLS decides who may actually touch which
 * row - a `volunteerId` that isn't the caller's own and isn't in their
 * organization comes back as `not-found`, not a thrown error, so this never
 * reveals whether the row exists elsewhere.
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

  const { data, error } = await supabase
    .from("volunteers")
    .update(toProfileColumns(parsed.data))
    .eq("id", volunteerId)
    .select("id")
    .maybeSingle()

  if (error) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", error) }
  }
  if (!data) {
    return { ok: false, error: { type: "not-found" } }
  }

  // Availability is a separate table (one row per selected day x shift
  // cell) - the whole grid is replaced wholesale rather than diffed, same as
  // the draft table's "saving again replaces it" pattern. Only reached once
  // the volunteers row above confirms this caller may touch this volunteer,
  // so nothing is deleted on a not-found.
  const { error: deleteError } = await supabase.from("volunteer_availability").delete().eq("volunteer_id", volunteerId)
  if (deleteError) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", deleteError) }
  }

  const { error: insertError } = await supabase.from("volunteer_availability").insert(
    parsed.data.availability.map((slot) => ({ volunteer_id: volunteerId, weekday: slot.weekday, shift: slot.shift }))
  )
  if (insertError) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", insertError) }
  }

  return { ok: true, data }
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
 * (updateVolunteerProfile would require them).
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

  const { data, error } = await supabase
    .from("volunteers")
    .update({
      phone: parsed.data.phone,
      location: parsed.data.location,
      ...(parsed.data.dateOfBirth ? { date_of_birth: parseDateOfBirth(parsed.data.dateOfBirth) } : {}),
    })
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle()

  if (error) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", error) }
  }
  if (!data) {
    return { ok: false, error: { type: "no-profile" } }
  }

  // Replaced wholesale, same as updateVolunteerProfile.
  const { error: deleteError } = await supabase.from("volunteer_availability").delete().eq("volunteer_id", data.id)
  if (deleteError) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", deleteError) }
  }

  const { error: insertError } = await supabase
    .from("volunteer_availability")
    .insert(parsed.data.availability.map((slot) => ({ volunteer_id: data.id, weekday: slot.weekday, shift: slot.shift })))
  if (insertError) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", insertError) }
  }

  return { ok: true, data }
}
