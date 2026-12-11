import { redirect } from "next/navigation"
import { Suspense } from "react"

import {
  ApplicationStatusScreen,
  getApplicationQuestions,
  getApplicationStatus,
  getOnboardingOrganization,
  loadDraft,
  OnboardingLayout,
  splitOnboardingDraft,
  supportContactEmail,
  VolunteerOnboardingWizard,
} from "@/features/volunteers"
import { getSession } from "@/lib/supabase/session"

/**
 * Reads cookies() (via the Supabase client) and can't be statically
 * prerendered, so it's isolated in its own component behind <Suspense>.
 * The proxy already sends signed-out visitors to /login; the page checks
 * again because the proxy is only a convenience.
 */
async function OnboardingContent({ reapply }: { reapply: boolean }) {
  const { supabase, user } = await getSession()
  if (!user) redirect("/login")

  const [status, organizationResult] = await Promise.all([getApplicationStatus(), getOnboardingOrganization()])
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
        contactEmail={organization?.contactEmail || supportContactEmail()}
        email={user.email ?? null}
        organizationName={organization?.name ?? null}
        estimatedReviewTime={organization?.estimatedReviewTime ?? null}
        imageUrl={organization?.imageUrl ?? null}
      />
    )
  }

  const [{ data: profile }, { data: volunteer }, questionsResult, draftResult] = await Promise.all([
    supabase.from("users").select("first_name, last_name, email").eq("id", user.id).maybeSingle(),
    supabase
      .from("volunteers")
      .select("id, phone, location, date_of_birth, availability:volunteer_availability(weekday, shift)")
      .eq("user_id", user.id)
      .maybeSingle(),
    getApplicationQuestions(),
    loadDraft(),
  ])

  return (
    <OnboardingLayout tagline={organization?.tagline} imageUrl={organization?.imageUrl}>
      <VolunteerOnboardingWizard
        displayFirstName={profile?.first_name ?? ""}
        displayLastName={profile?.last_name ?? ""}
        displayEmail={profile?.email ?? ""}
        userId={user.id}
        initialVolunteerId={volunteer?.id ?? null}
        initialProfile={
          volunteer && {
            phone: volunteer.phone ?? "",
            location: volunteer.location ?? "",
            // YYYY-MM-DD, or empty for a profile saved before the field existed.
            dateOfBirth: volunteer.date_of_birth ?? "",
            availability: volunteer.availability,
          }
        }
        questions={questionsResult.ok ? questionsResult.data : []}
        initialDraft={draftResult.ok && draftResult.data ? splitOnboardingDraft(draftResult.data.responses) : null}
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
