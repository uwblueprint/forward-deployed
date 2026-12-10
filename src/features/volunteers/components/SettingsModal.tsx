"use client"

import { useRouter } from "next/navigation"
import { SettingsIcon } from "lucide-react"

import { Dialog, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/dialog"

/**
 * Figma "Settings" (`904:15398`): /profile shown as a modal over the page it was
 * opened from (an intercepted route). Closing goes back to that page. The
 * children bring the body and footer (MyProfileForm variant="modal", or a
 * loading or error state in a ModalBody).
 */
export function SettingsModal({ children }: { children: React.ReactNode }) {
  const router = useRouter()

  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) router.back()
      }}
    >
      <ModalContent className="sm:h-[min(46rem,calc(100dvh-2rem))] sm:max-w-[1027px]">
        <ModalHeader icon={<SettingsIcon />}>
          <ModalTitle>Settings</ModalTitle>
        </ModalHeader>
        {children}
      </ModalContent>
    </Dialog>
  )
}
