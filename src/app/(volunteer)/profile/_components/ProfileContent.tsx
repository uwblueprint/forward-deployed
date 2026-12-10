import { redirect } from "next/navigation"

import { ErrorState } from "@/components/common/states"
import { ModalBody } from "@/components/ui/dialog"
import { MyProfileForm, getMyProfile, getMySettings } from "@/features/volunteers"
import { publicFileUrl } from "@/lib/storage"

/** Where "Contact support" writes to. Unset, the link isn't shown: there is nobody to write to. */
function contactEmail(): string | null {
  const value = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim()
  return value && value.includes("@") ? value : null
}

/** Loads the volunteer's own profile for the Settings modal and the standalone /profile page. Render inside <Suspense>. */
export async function ProfileContent({ variant }: { variant: "page" | "modal" }) {
  const [result, settingsResult] = await Promise.all([getMyProfile(), getMySettings()])

  if (!result.ok || !settingsResult.ok) {
    // The session ended between the layout's check and this read.
    const expired = [result, settingsResult].some((read) => !read.ok && read.error.type === "unauthenticated")
    if (expired) redirect("/login?next=/profile")
    const error = (
      <ErrorState title="Couldn't load your profile" description="Something went wrong. Refresh the page to try again." />
    )
    return variant === "modal" ? <ModalBody>{error}</ModalBody> : error
  }

  const { volunteer, canDeleteAccount } = settingsResult.data
  return (
    <MyProfileForm
      profile={result.data}
      variant={variant}
      contactEmail={contactEmail()}
      settings={
        volunteer && {
          avatarSrc: publicFileUrl("avatars", volunteer.avatarPath),
          bio: volunteer.bio,
          notifications: volunteer.notifications,
        }
      }
      canDeleteAccount={canDeleteAccount}
    />
  )
}
