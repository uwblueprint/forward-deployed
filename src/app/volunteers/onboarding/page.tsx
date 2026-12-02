import { Suspense } from "react"

import {
  ApplicationStatusScreen,
  getApplicationQuestionsAction,
  getApplicationStatusAction,
  loadDraftAction,
  OnboardingLayout,
  splitOnboardingDraft,
  VolunteerOnboardingWizard,
} from "@/features/volunteers"
import { createServerSupabaseClient } from "@/lib/supabase/server"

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
async function OnboardingContent() {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const status = await getApplicationStatusAction()
  if (status.ok && status.data) {
    // Its own full-page layout (not OnboardingLayout's wizard sidebar), per Figma.
    return <ApplicationStatusScreen status={status.data} />
  }

  let firstName = ""
  let lastName = ""
  let email = ""
  let volunteerId: string | null = null
  if (user) {
    const [{ data: profile }, { data: volunteer }] = await Promise.all([
      supabase.from("users").select("first_name, last_name, email").eq("id", user.id).maybeSingle(),
      supabase.from("volunteers").select("id").eq("user_id", user.id).maybeSingle(),
    ])
    firstName = profile?.first_name ?? ""
    lastName = profile?.last_name ?? ""
    email = profile?.email ?? ""
    volunteerId = volunteer?.id ?? null
  }

  const [questionsResult, draftResult] = await Promise.all([getApplicationQuestionsAction(), loadDraftAction()])
  const questions = questionsResult.ok ? questionsResult.data : []
  const draft = draftResult.ok && draftResult.data ? splitOnboardingDraft(draftResult.data.responses) : null

  return (
    <OnboardingLayout>
      <VolunteerOnboardingWizard
        displayFirstName={firstName}
        displayLastName={lastName}
        displayEmail={email}
        initialVolunteerId={volunteerId}
        questions={questions}
        initialDraft={draft}
      />
    </OnboardingLayout>
  )
}

export default function VolunteerOnboardingPage() {
  return (
    <Suspense>
      <OnboardingContent />
    </Suspense>
  )
}
