import { Suspense } from "react"

import { LoadingState } from "@/components/common/states"
import { ModalBody } from "@/components/ui/dialog"
import { SettingsModal } from "@/features/volunteers"

import { ProfileContent } from "../../profile/_components/ProfileContent"

/** /profile opened from inside the app: Settings as a modal over the current page. */
export default function SettingsModalPage() {
  return (
    <SettingsModal>
      <Suspense
        fallback={
          <ModalBody>
            <LoadingState label="Loading your settings" />
          </ModalBody>
        }
      >
        <ProfileContent variant="modal" />
      </Suspense>
    </SettingsModal>
  )
}
