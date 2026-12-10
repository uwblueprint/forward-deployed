"use client"

import { useRouter } from "next/navigation"
import { MailOpenIcon } from "lucide-react"

import { Dialog, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/dialog"

/**
 * Figma "Event-modal" frame: the /events/[id] page shown over the event list
 * (an intercepted route). Closing goes back to the list. On a desktop it is the
 * large modal (1149 wide, nearly the window's height, the body scrolls); on a
 * phone it is a bottom sheet under the top bar (Figma "iPhone 17 - 4/5"). The
 * children bring the header, body and footer (EventDetail, or a loading or
 * error state with EventModalHeader).
 */
export function EventModal({ children }: { children: React.ReactNode }) {
  const router = useRouter()

  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) router.back()
      }}
    >
      <ModalContent
        className={
          "sm:h-[calc(100dvh-2rem)] sm:max-w-[1149px] " +
          // Phone: a sheet from just under the top bar to the bottom edge, rounded on top only.
          "max-sm:top-14 max-sm:bottom-0 max-sm:left-0 max-sm:max-h-none max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:border-x-0 max-sm:border-b-0 max-sm:data-open:slide-in-from-bottom-8"
        }
      >
        {children}
      </ModalContent>
    </Dialog>
  )
}

/**
 * The modal's heading band: an open envelope, the title and the close button.
 * The phone sheet has no heading band (Figma), so there the title is kept for
 * screen readers only and the close button floats at the top right.
 */
export function EventModalHeader({ title }: { title: string }) {
  return (
    <ModalHeader
      icon={<MailOpenIcon className="max-sm:hidden" />}
      className="max-sm:absolute max-sm:top-0 max-sm:right-0 max-sm:z-10 max-sm:border-0 max-sm:bg-transparent max-sm:p-2"
    >
      <ModalTitle className="max-sm:sr-only">{title}</ModalTitle>
    </ModalHeader>
  )
}
