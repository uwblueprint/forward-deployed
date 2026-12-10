"use client"

import { Fragment, useLayoutEffect, useRef, useState } from "react"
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
  const [open, setOpen] = useState(true)
  // Counts the times it was opened again; the form is remade each time.
  const [opening, setOpening] = useState(0)
  const closed = useRef(false)
  // Next hides a route it leaves instead of unmounting it (Activity), so this
  // dialog keeps its state: opening Settings again would change the URL and
  // show nothing, or show the edits left unsaved by Cancel. Each time the route
  // is shown, it opens, and after a close the form starts from what was saved.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once per showing, before paint
    setOpen(true)
    if (closed.current) {
      closed.current = false
      setOpening((count) => count + 1)
    }
  }, [])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return
        closed.current = true
        setOpen(false)
        router.back()
      }}
    >
      <ModalContent className="sm:h-[min(46rem,calc(100dvh-2rem))] sm:max-w-[1027px]">
        <ModalHeader icon={<SettingsIcon />}>
          <ModalTitle>Settings</ModalTitle>
        </ModalHeader>
        <Fragment key={opening}>{children}</Fragment>
      </ModalContent>
    </Dialog>
  )
}
