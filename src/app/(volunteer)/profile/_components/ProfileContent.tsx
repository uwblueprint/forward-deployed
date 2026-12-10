import { redirect } from "next/navigation"

import { ErrorState } from "@/components/common/states"
import { ModalBody } from "@/components/ui/dialog"
import { MyProfileForm, getMyProfile } from "@/features/volunteers"

/** Where "Contact support" writes to. Unset, the link isn't shown: there is nobody to write to. */
function contactEmail(): string | null {
  const value = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim()
  return value && value.includes("@") ? value : null
}

/** Loads the volunteer's own profile for the Settings modal and the standalone /profile page. Render inside <Suspense>. */
export async function ProfileContent({ variant }: { variant: "page" | "modal" }) {
  const result = await getMyProfile()

  if (!result.ok) {
    // The session ended between the layout's check and this read.
    if (result.error.type === "unauthenticated") redirect("/login?next=/profile")
    const error = (
      <ErrorState title="Couldn't load your profile" description="Something went wrong. Refresh the page to try again." />
    )
    return variant === "modal" ? <ModalBody>{error}</ModalBody> : error
  }

  return <MyProfileForm profile={result.data} variant={variant} contactEmail={contactEmail()} />
}
