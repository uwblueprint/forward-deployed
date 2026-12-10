import { z } from "zod"
import { SHIFTS, WEEKDAYS } from "@/lib/availability-slots"

/**
 * Independently composable Zod schemas for the volunteer onboarding wizard
 * and the profile-edit form.
 *
 * The field groups below are the smallest composable units; the step
 * schemas and volunteerProfileUpdateSchema each compose whichever ones they
 * need. Nothing here depends on generated database row types, so regrouping
 * never forces a form-engine rewrite.
 */

export { SHIFTS, WEEKDAYS }

const weekdayEnum = z.enum(WEEKDAYS, "Pick a valid weekday")
const shiftEnum = z.enum(SHIFTS, "Pick a shift preference")

// Permissive on purpose: digits plus common separators, 7-20 characters.
// Real-world phone formatting varies too much to validate more strictly
// without a dedicated phone-number library.
const PHONE_PATTERN = /^[0-9+()\-\s]{7,20}$/

// --- Independent field groups -------------------------------------------------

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

// The database keeps birth dates strictly after this day and no later than
// today (volunteers_date_of_birth_range).
const DATE_OF_BIRTH_AFTER = "1900-01-01"

/** Today as YYYY-MM-DD in UTC: the database's current_date runs on UTC too. */
function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
// Day first, as the onboarding design writes dates ("29-10-2026" on the status
// screen). Any of / - . or a space between the parts, or none at all.
const DAY_FIRST_DATE = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/
const DAY_FIRST_DIGITS = /^(\d{2})(\d{2})(\d{4})$/

/**
 * Reads a date typed as DD/MM/YYYY (or given as YYYY-MM-DD, the stored form)
 * and returns it as YYYY-MM-DD, or null when it isn't a real calendar date.
 */
export function parseDateOfBirth(value: string): string | null {
  const text = value.trim()
  const iso = ISO_DATE.exec(text)
  const dayFirst = DAY_FIRST_DATE.exec(text) ?? DAY_FIRST_DIGITS.exec(text)
  let parts: [number, number, number]
  if (iso) parts = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (dayFirst) parts = [Number(dayFirst[3]), Number(dayFirst[2]), Number(dayFirst[1])]
  else return null

  const [year, month, day] = parts
  const date = new Date(Date.UTC(year, month - 1, day))
  // Date rolls 31/02 over into March; a real date comes back unchanged.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return date.toISOString().slice(0, 10)
}

/** A stored YYYY-MM-DD date as the wizard's field shows it, DD/MM/YYYY. */
export function formatDateOfBirthInput(isoDate: string | null | undefined): string {
  const match = isoDate ? ISO_DATE.exec(isoDate) : null
  return match ? `${match[3]}/${match[2]}/${match[1]}` : ""
}

const DATE_OF_BIRTH_REQUIRED = "Date of birth is required"

/**
 * Checks the date as typed and leaves it as typed: the wizard writes a step's
 * parsed values back into its fields, so a converted value would change what
 * the volunteer sees. The server stores parseDateOfBirth's YYYY-MM-DD.
 */
export const dateOfBirthSchema = z.object({
  dateOfBirth: z
    .string(DATE_OF_BIRTH_REQUIRED)
    .trim()
    .min(1, DATE_OF_BIRTH_REQUIRED)
    .superRefine((value, ctx) => {
      if (!value) return
      const isoDate = parseDateOfBirth(value)
      if (!isoDate) ctx.addIssue({ code: "custom", message: "Enter a real date as DD/MM/YYYY" })
      else if (isoDate <= DATE_OF_BIRTH_AFTER) ctx.addIssue({ code: "custom", message: "Enter a date after 1 January 1900" })
      else if (isoDate > todayIsoDate()) ctx.addIssue({ code: "custom", message: "Date of birth can't be in the future" })
    }),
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

/** The largest resume the wizard uploads and the database records (applications_resume_file_size_range). */
export const RESUME_MAX_BYTES = 5 * 1024 * 1024

/**
 * The resume as the applicant picked it, so staff see its real name: the
 * stored copy is renamed to a random id and never carries this name.
 */
export const resumeFileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "The resume needs a file name")
    .max(255, "Rename the resume to 255 characters or fewer"),
  size: z
    .number()
    .int()
    .min(1, "The resume file is empty")
    .max(RESUME_MAX_BYTES, "Attach a PDF of 5 MB or less"),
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

// Date of birth is asked only here: the profile-edit forms don't show it, so
// volunteerProfileUpdateSchema below leaves it out.
export const stepOneSchema = personalDetailsSchema.extend(dateOfBirthSchema.shape)
export const stepTwoSchema = availabilitySchema
export const stepThreeSchema = resumeSchema
export const stepFourSchema = consentSchema

/** Ordered step schemas, ready to pass directly as useMultiStepWizard's `stepSchemas`. */
export const volunteerOnboardingStepSchemas = [stepOneSchema, stepTwoSchema, stepThreeSchema, stepFourSchema] as const

/** The full, combined payload across all four steps. */
export const volunteerOnboardingSchema = stepOneSchema.merge(stepTwoSchema).merge(stepThreeSchema).merge(stepFourSchema)

// --- Form-input types (never generated database row types) -------------------

export type PersonalDetails = z.infer<typeof personalDetailsSchema>
export type DateOfBirth = z.infer<typeof dateOfBirthSchema>
export type ResumeFile = z.infer<typeof resumeFileSchema>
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
 *
 * Onboarding no longer asks for skills or an emergency contact, so a profile
 * can be saved without them: skills may be empty, and the emergency contact
 * may be left blank as a whole. A contact that is started must be complete.
 */
export const volunteerProfileUpdateSchema = personalDetailsSchema
  .merge(availabilitySchema)
  .extend({
    skills: z.array(z.string().trim().min(1)),
    emergencyContactName: z.string().trim(),
    emergencyContactPhone: z.string().trim(),
    emergencyContactRelationship: z.string().trim(),
  })
  .superRefine((profile, ctx) => {
    const { emergencyContactName, emergencyContactPhone, emergencyContactRelationship } = profile
    if (!emergencyContactName && !emergencyContactPhone && !emergencyContactRelationship) return
    const contact = emergencyContactSchema.safeParse({
      emergencyContactName,
      emergencyContactPhone,
      emergencyContactRelationship,
    })
    if (!contact.success) {
      for (const issue of contact.error.issues) ctx.addIssue({ code: "custom", path: issue.path, message: issue.message })
    }
  })

export type VolunteerProfileUpdate = z.infer<typeof volunteerProfileUpdateSchema>

/** A person's name, as collected at signup. */
export const userNameSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(100, "Keep the first name to 100 characters or fewer"),
  lastName: z.string().trim().min(1, "Last name is required").max(100, "Keep the last name to 100 characters or fewer"),
})

export type UserName = z.infer<typeof userNameSchema>
