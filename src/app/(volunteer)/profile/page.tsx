import { Suspense } from "react"

import { LoadingState } from "@/components/common/states"

import { ProfileContent } from "./_components/ProfileContent"

/** Settings on a direct visit or refresh; from a link inside the app it opens as a modal instead (@settings). */
export default function ProfilePage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <h1 className="text-header-lg">Settings</h1>
      <Suspense fallback={<LoadingState />}>
        <ProfileContent variant="page" />
      </Suspense>
    </div>
  )
}
