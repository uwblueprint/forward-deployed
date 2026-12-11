import { z } from "zod"

import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { getSession } from "@/lib/supabase/session"

import {
  availabilitySchema,
  onboardingDetailsSchema,
  parseDateOfBirth,
  stepOneSchema,
  volunteerProfileUpdateSchema,
  type VolunteerProfileUpdate,
} from "../schemas/volunteerSchema"
import { myVolunteerId, validationFailure } from "./common"

export type { VolunteerProfileUpdate }

export type VolunteerProfileError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type VolunteerProfileResult<T> = Result<T, VolunteerProfileError>

type Saved = Promise<VolunteerProfileResult<{ id: string }>>

/*
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Each saves the profile and its availability (public.volunteer_availability,
 * one row per day x shift cell, replaced wholesale) in one database call, so a
 * failed save never leaves half of it behind. None touches `status` (outside
 * the API's column grant) or `consent_accepted_at` (submitVolunteerApplication
 * records consent once, at submit). Name and email live on the users table.
 */

/** The day x shift grid as the database functions take it: a JSON list of { weekday, shift }. */
function toAvailability(slots: VolunteerProfileUpdate["availability"]) {
  return slots.map(({ weekday, shift }) => ({ weekday, shift }))
}

// Basic Info (phone, location, date of birth) and Availability, as the wizard checked them.
const newProfileSchema = stepOneSchema.extend(availabilitySchema.shape)

/**
 * Creates the signed-in user's profile from the wizard's first two steps
 * (public.create_my_volunteer_profile). The wizard calls it before Questions:
 * the resume uploaded there is stored under the volunteer's id (see the
 * `resumes` bucket's policies), so the profile has to exist first.
 */
export async function submitVolunteerOnboarding(input: unknown): Saved {
  const parsed = newProfileSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { phone, location, dateOfBirth, availability } = parsed.data
  const { data: volunteerId, error } = await supabase.rpc("create_my_volunteer_profile", {
    new_phone: phone,
    new_location: location,
    // The schema has already refused a date it can't read.
    new_date_of_birth: parseDateOfBirth(dateOfBirth)!,
    new_availability: toAvailability(availability),
  })
  if (error || !volunteerId) {
    return { ok: false, error: backendError("volunteers/volunteerProfile", error ?? "no profile id came back") }
  }
  return { ok: true, data: { id: volunteerId } }
}

/**
 * Phone, location, availability, skills and emergency contact
 * (public.update_volunteer_profile), for the volunteer themself or staff of
 * their organization. The function runs as the caller, so RLS decides who may
 * touch which row: an id outside the caller's reach comes back `not-found`,
 * never revealing whether the row exists elsewhere.
 */
export async function updateVolunteerProfile(volunteerId: string, input: unknown): Saved {
  const parsed = volunteerProfileUpdateSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  // A malformed id can't match anyone. Checked here so Postgres's own
  // complaint about it never travels back to the browser.
  if (!z.guid().safeParse(volunteerId).success) return { ok: false, error: { type: "not-found" } }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const profile = parsed.data
  // Null when RLS hides the row: nothing was saved, availability included.
  const { data: savedId, error } = await supabase.rpc("update_volunteer_profile", {
    target_volunteer_id: volunteerId,
    new_phone: profile.phone,
    new_location: profile.location,
    new_skills: profile.skills,
    new_availability: toAvailability(profile.availability),
    // A contact left blank is left out, which the database stores as none.
    new_emergency_contact_name: profile.emergencyContactName || undefined,
    new_emergency_contact_phone: profile.emergencyContactPhone || undefined,
    new_emergency_contact_relationship: profile.emergencyContactRelationship || undefined,
  })
  if (error) return { ok: false, error: backendError("volunteers/volunteerProfile", error) }
  if (!savedId) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: { id: savedId } }
}

/** Convenience for the common case: a volunteer updating their own profile. */
export async function updateMyVolunteerProfile(input: unknown): Saved {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const volunteer = await myVolunteerId(supabase, user.id, "volunteers/volunteerProfile")
  if (!volunteer.ok) return volunteer
  return updateVolunteerProfile(volunteer.data, input)
}

/**
 * The wizard's first two steps for someone who already has a profile (a
 * returning visitor, or a volunteer applying again), and My Profile's details
 * (public.update_my_onboarding_details). Skills and the emergency contact,
 * which neither asks for, are left as they are.
 */
export async function updateMyOnboardingDetails(input: unknown): Saved {
  const parsed = onboardingDetailsSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  // Left out, the date of birth keeps its stored value.
  const dateOfBirth = parsed.data.dateOfBirth ? parseDateOfBirth(parsed.data.dateOfBirth) : null
  const { data: savedId, error } = await supabase.rpc("update_my_onboarding_details", {
    new_phone: parsed.data.phone,
    new_location: parsed.data.location,
    new_availability: toAvailability(parsed.data.availability),
    ...(dateOfBirth ? { new_date_of_birth: dateOfBirth } : {}),
  })
  if (error) return { ok: false, error: backendError("volunteers/volunteerProfile", error) }
  if (!savedId) return { ok: false, error: { type: "no-profile" } }
  return { ok: true, data: { id: savedId } }
}
