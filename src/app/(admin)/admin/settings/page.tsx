import { Suspense } from "react"

import { ErrorState, LoadingState } from "@/components/common/states"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { requireRole } from "@/features/auth"
import { CustomQuestionsEditor, OrganizationFileField, OrganizationSettingsForm, getSettings } from "@/features/settings"

async function OrganizationSettings() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole("admin")

  const result = await getSettings()
  if (!result.ok) {
    console.error("Failed to load settings", result.error)
    return (
      <ErrorState title="Couldn't load settings" description="Refresh the page to try again." />
    )
  }

  const { organization, onboardingImageUrl, hasWaiver, applicationQuestions, registrationQuestions } = result.data

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Organization</CardTitle>
          <CardDescription>
            Your organization&apos;s name, what applicants see while onboarding, and the lists staff and volunteers
            pick from.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrganizationSettingsForm organization={organization} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Onboarding files</CardTitle>
          <CardDescription>Each one saves as soon as it uploads.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-8">
          <OrganizationFileField
            kind="onboarding-image"
            label="Onboarding image"
            description="One photo, shown in black and white beside the onboarding steps and on the screens after them. JPG, PNG or WebP, 5 MB or less. Without one, the built-in photo shows."
            imageUrl={onboardingImageUrl}
          />
          <OrganizationFileField
            kind="waiver"
            label="Waiver"
            description="Applicants download this, sign it and upload the signed copy before they can submit. Staff see the signed copies on each volunteer's profile. PDF, 5 MB or less."
            fileHref={hasWaiver ? "/admin/settings/waiver" : null}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Application questions</CardTitle>
          <CardDescription>Asked when someone applies to volunteer.</CardDescription>
        </CardHeader>
        <CardContent>
          <CustomQuestionsEditor entityType="application" questions={applicationQuestions} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Event signup questions</CardTitle>
          <CardDescription>Asked when a volunteer signs up for an event.</CardDescription>
        </CardHeader>
        <CardContent>
          <CustomQuestionsEditor entityType="registration" questions={registrationQuestions} />
        </CardContent>
      </Card>
    </>
  )
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading settings" />}>
      <OrganizationSettings />
    </Suspense>
  )
}
