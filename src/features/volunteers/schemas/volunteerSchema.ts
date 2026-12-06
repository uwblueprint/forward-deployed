import { z } from "zod"

/**
 * Independently composable Zod schemas for the volunteer onboarding wizard
 * and the profile-edit form.
 *
 * The field groups below are the smallest composable units; the step
 * schemas and volunteerProfileUpdateSchema each compose whichever ones they
 * need. Nothing here depends on generated database row types, so regrouping
 * never forces a form-engine rewrite.
 */

export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const

export const SHIFTS = ["morning", "afternoon", "evening"] as const

const weekdayEnum = z.enum(WEEKDAYS, "Pick a valid weekday")
const shiftEnum = z.enum(SHIFTS, "Pick a shift preference")

// Permissive on purpose: digits plus common separators, 7-20 characters.
// Real-world phone formatting varies too much to validate more strictly
// without a dedicated phone-number library.
const PHONE_PATTERN = /^[0-9+()\-\s]{7,20}$/

// --- Five independent field groups -----------------------------------------

// Only phone/location (volunteers table) live here. first_name/last_name
// (users table) are collected at registration (see #19) and no longer
// re-collected by this wizard - the component displays the already-saved
// name as a prefilled, read-only value instead of asking for it twice.
// Email isn't collected here at all either: it's already on the users
// table, mirrored from auth.users by a DB trigger, and is not updatable
// through this form (see access_control.sql's grants).
export const personalDetailsSchema = z.object({
  phone: z.string().trim().regex(PHONE_PATTERN, "Enter a valid phone number"),
  location: z.string().trim().min(1, "Location is required"),
})

// A day x shift grid (FOR-105): any combination of (weekday, shift) is
// independently selectable - e.g. Saturday morning and Tuesday evening,
// without being available Saturday evening or Tuesday morning. Matches
// public.volunteer_availability, one row per selected cell.
export const availabilitySlotSchema = z.object({
  weekday: weekdayEnum,
  shift: shiftEnum,
})

export const availabilitySchema = z.object({
  availability: z.array(availabilitySlotSchema).min(1, "Select at least one time you're available"),
})

export const skillsSchema = z.object({
  skills: z.array(z.string().trim().min(1)).min(1, "Select or enter at least one skill"),
})

export const emergencyContactSchema = z.object({
  emergencyContactName: z.string().trim().min(1, "Emergency contact name is required"),
  emergencyContactPhone: z.string().trim().regex(PHONE_PATTERN, "Enter a valid phone number"),
  emergencyContactRelationship: z
    .string()
    .trim()
    .min(1, "Relationship to emergency contact is required"),
})

export const consentSchema = z.object({
  agreedToTerms: z.literal(true, { message: "You must accept the terms to continue" }),
})

/** The one fixed field on the "Questions" step - the organization's own
 * custom questions are the rest of that step, but aren't representable as a
 * static schema (see stepThreeSchema below). */
export const resumeSchema = z.object({
  resumePath: z.string().trim().min(1, "Attach your resume as a PDF"),
})

// --- Four composed onboarding steps, matching the frozen Figma design ----------
// Skills and emergency contact are no longer collected at onboarding at all -
// the design replaced them with the organization's own configurable
// questions. Only a later profile edit (volunteerProfileUpdateSchema below)
// still offers them.
//
// Step 3 ("Questions") also includes the organization's custom questions,
// fetched at runtime and validated with validateCustomFieldAnswers
// (src/lib/customFieldAnswers.ts) - not part of this static schema, since
// they vary per organization. stepThreeSchema only covers this step's one
// fixed field, the resume.

export const stepOneSchema = personalDetailsSchema
export const stepTwoSchema = availabilitySchema
export const stepThreeSchema = resumeSchema
export const stepFourSchema = consentSchema

/** Ordered step schemas, ready to pass directly as useMultiStepWizard's `stepSchemas`. */
export const volunteerOnboardingStepSchemas = [stepOneSchema, stepTwoSchema, stepThreeSchema, stepFourSchema] as const

/** The full, combined payload across all four steps. */
export const volunteerOnboardingSchema = stepOneSchema.merge(stepTwoSchema).merge(stepThreeSchema).merge(stepFourSchema)

// --- Form-input types (never generated database row types) -------------------

export type PersonalDetails = z.infer<typeof personalDetailsSchema>
export type Availability = z.infer<typeof availabilitySchema>
export type AvailabilitySlot = z.infer<typeof availabilitySlotSchema>
export type Skills = z.infer<typeof skillsSchema>
export type EmergencyContact = z.infer<typeof emergencyContactSchema>
export type Consent = z.infer<typeof consentSchema>
export type Resume = z.infer<typeof resumeSchema>

export type VolunteerOnboardingStepOne = z.infer<typeof stepOneSchema>
export type VolunteerOnboardingStepTwo = z.infer<typeof stepTwoSchema>
export type VolunteerOnboardingStepThree = z.infer<typeof stepThreeSchema>
export type VolunteerOnboardingStepFour = z.infer<typeof stepFourSchema>

export type VolunteerOnboardingPayload = z.infer<typeof volunteerOnboardingSchema>

// --- Profile edits after onboarding --------------------------------------------

/**
 * Everything a volunteer or staff member can change on an existing profile.
 * Consent is never part of it, and name and email live on the users table.
 */
export const volunteerProfileUpdateSchema = personalDetailsSchema
  .merge(availabilitySchema)
  .merge(skillsSchema)
  .merge(emergencyContactSchema)

export type VolunteerProfileUpdate = z.infer<typeof volunteerProfileUpdateSchema>

/** A person's name, as collected at signup. */
export const userNameSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(100, "Keep the first name to 100 characters or fewer"),
  lastName: z.string().trim().min(1, "Last name is required").max(100, "Keep the last name to 100 characters or fewer"),
})

export type UserName = z.infer<typeof userNameSchema>
