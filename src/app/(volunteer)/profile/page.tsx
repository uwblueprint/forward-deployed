import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { ErrorState, LoadingState } from "@/components/common/states"
import { MyProfileForm, getMyProfile } from "@/features/volunteers"

async function Profile() {
  const result = await getMyProfile()

  if (!result.ok) {
    // The session ended between the layout's check and this read.
    if (result.error.type === "unauthenticated") redirect("/login?next=/profile")
    return <ErrorState title="Couldn't load your profile" description="Something went wrong. Refresh the page to try again." />
  }

  return (
    <>
      {!result.data.details && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-body-sm">
          Phone, location and availability are added when you{" "}
          <Link href="/volunteers/onboarding" className="font-medium text-brand underline underline-offset-4">
            finish your volunteer application
          </Link>
          .
        </p>
      )}
      <MyProfileForm profile={result.data} />
    </>
  )
}

export default function ProfilePage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-header-lg">Profile</h1>
        <p className="text-body-sm text-muted-foreground">Your personal information.</p>
      </div>
      <Suspense fallback={<LoadingState />}>
        <Profile />
      </Suspense>
    </div>
  )
}
