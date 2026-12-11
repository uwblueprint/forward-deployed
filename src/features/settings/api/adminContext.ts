import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js"

import { optionStrings } from "@/lib/customFieldAnswers"
import { CHECK_VIOLATION, RLS_VIOLATION } from "@/lib/pg-errors"
import type { Result } from "@/lib/result"
import { backendError } from "@/lib/server-errors"
import { requireStaffMembership, type StaffMembership } from "@/lib/staff-session"
import type { Database, Tables } from "@/lib/supabase/database.types"

import { CUSTOM_FIELD_TYPES, type CustomFieldType } from "../schemas/settingsSchema"

export type SettingsError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "not-allowed" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type SettingsResult<T> = Result<T, SettingsError>

/** A question as the settings screens show it. */
export interface CustomQuestion {
  id: string
  fieldName: string
  fieldType: CustomFieldType
  required: boolean
  options: string[]
  position: number
  /** Helper text shown under the question, or null. */
  description: string | null
}

export type AdminContext = { supabase: SupabaseClient<Database>; organizationId: string }

/**
 * The signed-in admin's or manager's organization. Only an event's own
 * questions are staff business; everything else in settings is admin-only, so
 * callers check what a manager is touching.
 */
export async function getStaffContext(): Promise<SettingsResult<StaffMembership>> {
  const staff = await requireStaffMembership("settings/adminContext")
  if (staff.ok) return staff
  return { ok: false, error: staff.error.type === "forbidden" ? { type: "not-allowed" } : staff.error }
}

/**
 * The signed-in admin's organization. The database enforces the same rule
 * (RLS lets only admins change settings and questions); checking here first
 * turns a refusal into a clear not-allowed instead of zero rows changed.
 */
export async function getAdminContext(): Promise<SettingsResult<AdminContext>> {
  const context = await getStaffContext()
  if (context.ok && context.data.role !== "admin") return { ok: false, error: { type: "not-allowed" } }
  return context
}

// Check constraints the settings tables have, by the field they're about.
const CHECK_CONSTRAINT_FIELDS: Array<[constraint: string, field: string, message: string]> = [
  ["custom_fields_options_check", "options", "Select questions need at least one option; other types have none"],
  ["custom_fields_field_name_check", "fieldName", "Enter the question"],
  ["custom_fields_field_type_check", "fieldType", "Pick a question type"],
  ["organizations_settings_lists", "form", "Categories and skills must be lists of text"],
  ["custom_fields_description_length", "description", "Keep the helper text to 500 characters or fewer"],
  ["custom_fields_file_only_on_registration", "fieldType", "Only registration questions can ask for a file"],
  ["organizations_contact_email_format", "contactEmail", "Enter an email address like name@example.org"],
  ["organizations_estimated_review_time_length", "estimatedReviewTime", "Keep it to 50 characters or fewer"],
  ["organizations_onboarding_tagline_length", "onboardingTagline", "Keep the tagline to 300 characters or fewer"],
]

/** A permission refusal or a failed check is expected; anything else is not. */
export function fromDatabaseError(error: PostgrestError): SettingsError {
  if (error.code === RLS_VIOLATION) {
    return { type: "not-allowed" }
  }
  if (error.code === CHECK_VIOLATION) {
    const match = CHECK_CONSTRAINT_FIELDS.find(([constraint]) => error.message.includes(constraint))
    if (match) return { type: "validation", fieldErrors: { [match[1]]: [match[2]] } }
    // A check this list doesn't know. Its text names database rules, so log it and say something plain.
    console.error("[settings/adminContext] unmapped check violation", error)
    return { type: "validation", fieldErrors: { form: ["One of these values isn't allowed. Check the form and try again."] } }
  }
  return backendError("settings/adminContext", error)
}

export function toCustomQuestion(field: Tables<"custom_fields">): CustomQuestion {
  return {
    id: field.id,
    fieldName: field.field_name,
    // The database only allows the known types.
    fieldType: (CUSTOM_FIELD_TYPES as readonly string[]).includes(field.field_type)
      ? (field.field_type as CustomFieldType)
      : "text",
    required: field.required,
    options: optionStrings(field.options),
    position: field.position,
    description: field.description ?? null,
  }
}
