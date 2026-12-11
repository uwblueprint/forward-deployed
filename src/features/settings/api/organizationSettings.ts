import type { Json } from "@/lib/supabase/database.types"
import { publicFileUrl } from "@/lib/storage"
import { optionStrings } from "@/lib/customFieldAnswers"
import { validationFailure } from "@/lib/server-errors"

import { organizationSettingsSchema, type OrganizationSettings } from "../schemas/settingsSchema"
import {
  fromDatabaseError,
  getAdminContext,
  toCustomQuestion,
  type CustomQuestion,
  type SettingsResult,
} from "./adminContext"

export interface SettingsPageData {
  organization: OrganizationSettings
  /** The onboarding side panel's photo, or null for the built-in one. */
  onboardingImageUrl: string | null
  /** Whether applicants must sign the organization's waiver. Open it at /admin/settings/waiver. */
  hasWaiver: boolean
  applicationQuestions: CustomQuestion[]
  registrationQuestions: CustomQuestion[]
}

function settingsObject(settings: Json): Record<string, Json | undefined> {
  return typeof settings === "object" && settings !== null && !Array.isArray(settings) ? settings : {}
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or a server component; do not add "use server" to this file.
 *
 * Admin-only. Everything the settings page shows: the organization's name,
 * contact address, default rejection message, event categories, skill
 * options and onboarding values (tagline, review time, photo, waiver,
 * auto-accept), and its own custom questions for applications and event
 * signups, in order. Each event's own questions belong to the event.
 */
export async function getSettings(): Promise<SettingsResult<SettingsPageData>> {
  const context = await getAdminContext()
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const [organizationResult, fieldsResult] = await Promise.all([
    supabase
      .from("organizations")
      .select(
        "name, default_rejection_message, settings, contact_email, estimated_review_time, onboarding_tagline, onboarding_image_path, auto_accept_applications, waiver_path"
      )
      .eq("id", organizationId)
      .maybeSingle(),
    supabase
      .from("custom_fields")
      .select("*")
      .eq("organization_id", organizationId)
      .is("event_id", null)
      .order("position")
      // Same tie-break as the questions snapshot the database saves with each answer.
      .order("id"),
  ])

  if (organizationResult.error) return { ok: false, error: fromDatabaseError(organizationResult.error) }
  if (fieldsResult.error) return { ok: false, error: fromDatabaseError(fieldsResult.error) }
  if (!organizationResult.data) return { ok: false, error: { type: "not-found" } }

  const organization = organizationResult.data
  const settings = settingsObject(organization.settings)
  const fields = fieldsResult.data ?? []

  return {
    ok: true,
    data: {
      organization: {
        name: organization.name,
        defaultRejectionMessage: organization.default_rejection_message,
        eventCategories: optionStrings(settings.event_categories),
        skills: optionStrings(settings.skills),
        contactEmail: organization.contact_email,
        estimatedReviewTime: organization.estimated_review_time,
        onboardingTagline: organization.onboarding_tagline,
        autoAcceptApplications: organization.auto_accept_applications,
      },
      onboardingImageUrl: publicFileUrl("org-assets", organization.onboarding_image_path),
      hasWaiver: Boolean(organization.waiver_path),
      applicationQuestions: fields.filter((field) => field.entity_type === "application").map(toCustomQuestion),
      registrationQuestions: fields.filter((field) => field.entity_type === "registration").map(toCustomQuestion),
    },
  }
}

/**
 * Admin-only. Saves the organization's name, default rejection message
 * (blank clears it), event categories, and skill options, and, when given,
 * its contact address, estimated review time, onboarding tagline and whether
 * applications are accepted automatically (blank text clears). Other keys in
 * `settings` are kept as they are. The onboarding photo and the waiver are
 * files, saved on their own (organizationFiles.ts).
 */
export async function updateOrganizationSettings(input: unknown): Promise<SettingsResult<OrganizationSettings>> {
  const parsed = organizationSettingsSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const context = await getAdminContext()
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const { data: current, error: readError } = await supabase
    .from("organizations")
    .select("settings")
    .eq("id", organizationId)
    .maybeSingle()

  if (readError) return { ok: false, error: fromDatabaseError(readError) }
  if (!current) return { ok: false, error: { type: "not-found" } }

  const { contactEmail, estimatedReviewTime, onboardingTagline, autoAcceptApplications } = parsed.data
  const { data, error } = await supabase
    .from("organizations")
    .update({
      name: parsed.data.name,
      default_rejection_message: parsed.data.defaultRejectionMessage,
      settings: {
        ...settingsObject(current.settings),
        event_categories: parsed.data.eventCategories,
        skills: parsed.data.skills,
      },
      // Left out of the input, a value stays as it is.
      ...(contactEmail !== undefined && { contact_email: contactEmail }),
      ...(estimatedReviewTime !== undefined && { estimated_review_time: estimatedReviewTime }),
      ...(onboardingTagline !== undefined && { onboarding_tagline: onboardingTagline }),
      ...(autoAcceptApplications !== undefined && { auto_accept_applications: autoAcceptApplications }),
    })
    .eq("id", organizationId)
    .select("id")
    .maybeSingle()

  if (error) return { ok: false, error: fromDatabaseError(error) }
  if (!data) return { ok: false, error: { type: "not-found" } }

  return { ok: true, data: parsed.data }
}
