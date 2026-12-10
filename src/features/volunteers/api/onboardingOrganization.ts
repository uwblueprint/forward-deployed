import { publicFileUrl } from "@/lib/storage"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"

export type OnboardingOrganizationError = { type: "unauthenticated" } | { type: "backend"; message: string }

/** What the organization says about itself on onboarding (Settings > Organization > Onboarding). */
export interface OnboardingOrganization {
  name: string
  /** Where "Contact Us" writes to. */
  contactEmail: string | null
  /** "Estimated review time" on the in-review screen, as typed, e.g. "3-10 days". */
  estimatedReviewTime: string | null
  /** The side panel's line under the logo. */
  tagline: string | null
  /** The side panel's photo (public bucket org-assets), shown desaturated. */
  imageUrl: string | null
  /** The organization asks applicants to sign its waiver. */
  hasWaiver: boolean
}

/**
 * Plain server-side function - not a Server Action.
 *
 * The caller's organization as onboarding shows it, or null before they
 * belong to one. Every member reads these columns, applicants included.
 */
export async function getOnboardingOrganization(): Promise<
  Result<OnboardingOrganization | null, OnboardingOrganizationError>
> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data, error } = await supabase
    .from("memberships")
    .select(
      "organization:organizations(name, contact_email, estimated_review_time, onboarding_tagline, onboarding_image_path, waiver_path)"
    )
    .eq("user_id", user.id)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("volunteers/onboardingOrganization", error) }

  const organization = data?.organization
  if (!organization) return { ok: true, data: null }

  return {
    ok: true,
    data: {
      name: organization.name,
      contactEmail: organization.contact_email,
      estimatedReviewTime: organization.estimated_review_time?.trim() || null,
      tagline: organization.onboarding_tagline?.trim() || null,
      imageUrl: publicFileUrl("org-assets", organization.onboarding_image_path),
      hasWaiver: Boolean(organization.waiver_path),
    },
  }
}
