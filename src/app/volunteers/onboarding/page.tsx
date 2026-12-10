import { Suspense } from "react"

import {
  ApplicationStatusScreen,
  getApplicationQuestionsAction,
  getApplicationStatusAction,
  getOnboardingOrganization,
  loadDraftAction,
  OnboardingLayout,
  splitOnboardingDraft,
  VolunteerOnboardingWizard,
} from "@/features/volunteers"
import type { VolunteerAvailabilitySlot } from "@/lib/adapters"
import { getSession } from "@/lib/supabase/session"

/**
 * Reads cookies() (via the Supabase client) and can't be statically
 * prerendered, so it's isolated in its own component behind <Suspense>,
 * same pattern as RequireSession/VolunteerDashboard elsewhere in the app.
 *
 * A signed-out visit renders the wizard with blank display fields and no
 * volunteer id - submitting then fails with the wizard's own
 * "session has expired" message, same as the rest of this page's not-yet
 * auth-gated behavior.
 */
/**
 * Where "Contact Us" writes to: the organization's contact email, else the
 * deployment's. Unset, the button isn't shown: there is nobody to write to.
 */
function contactEmail(organizationEmail: string | null | undefined): string | null {
  if (organizationEmail) return organizationEmail
  const value = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim()
  return value && value.includes("@") ? value : null
}

async function OnboardingContent({ reapply }: { reapply: boolean }) {
  const { supabase, user } = await getSession()

  const [status, organizationResult] = await Promise.all([getApplicationStatusAction(), getOnboardingOrganization()])
  // Without it onboarding shows the built-in tagline and photo, and asks for no waiver.
  if (!organizationResult.ok && organizationResult.error.type === "backend") {
    console.error("Failed to load the organization for onboarding", organizationResult.error)
  }
  const organization = organizationResult.ok ? organizationResult.data : null
  // A rejected volunteer who asked to apply again gets the wizard back. Anyone
  // else with an application sees where it stands; the database refuses a
  // second open application and one from an approved volunteer either way.
  const applyingAgain = reapply && status.ok && status.data?.status === "rejected"
  if (status.ok && status.data && !applyingAgain) {
    // Its own full-page layout (not OnboardingLayout's wizard sidebar), per Figma. The organisation
    // the volunteer belongs to names itself on "You're in!" and sets the review time and contact.
    return (
      <ApplicationStatusScreen
        status={status.data}
        contactEmail={contactEmail(organization?.contactEmail)}
        email={user?.email ?? null}
        organizationName={organization?.name ?? null}
        estimatedReviewTime={organization?.estimatedReviewTime ?? null}
        imageUrl={organization?.imageUrl ?? null}
      />
    )
  }

  let firstName = ""
  let lastName = ""
  let email = ""
  let volunteerId: string | null = null
  let existingProfile: {
    phone: string
    location: string
    /** YYYY-MM-DD, or empty for a profile saved before the field existed. */
    dateOfBirth: string
    availability: VolunteerAvailabilitySlot[]
  } | null = null
  if (user) {
    const [{ data: profile }, { data: volunteer }] = await Promise.all([
      supabase.from("users").select("first_name, last_name, email").eq("id", user.id).maybeSingle(),
      supabase
        .from("volunteers")
        .select("id, phone, location, date_of_birth, availability:volunteer_availability(weekday, shift)")
        .eq("user_id", user.id)
        .maybeSingle(),
    ])
    firstName = profile?.first_name ?? ""
    lastName = profile?.last_name ?? ""
    email = profile?.email ?? ""
    volunteerId = volunteer?.id ?? null
    if (volunteer) {
      existingProfile = {
        phone: volunteer.phone ?? "",
        location: volunteer.location ?? "",
        dateOfBirth: volunteer.date_of_birth ?? "",
        availability: volunteer.availability,
      }
    }
  }

  const [questionsResult, draftResult] = await Promise.all([getApplicationQuestionsAction(), loadDraftAction()])
  const questions = questionsResult.ok ? questionsResult.data : []
  const draft = draftResult.ok && draftResult.data ? splitOnboardingDraft(draftResult.data.responses) : null

  return (
    <OnboardingLayout tagline={organization?.tagline} imageUrl={organization?.imageUrl}>
      <VolunteerOnboardingWizard
        displayFirstName={firstName}
        displayLastName={lastName}
        displayEmail={email}
        userId={user?.id ?? null}
        initialVolunteerId={volunteerId}
        initialProfile={existingProfile}
        questions={questions}
        initialDraft={draft}
        requiresWaiver={organization?.hasWaiver ?? false}
      />
    </OnboardingLayout>
  )
}

export default function VolunteerOnboardingPage({ searchParams }: PageProps<"/volunteers/onboarding">) {
  return (
    <Suspense>
      {searchParams.then((query) => (
        <OnboardingContent reapply={query.reapply === "1"} />
      ))}
    </Suspense>
  )
}
