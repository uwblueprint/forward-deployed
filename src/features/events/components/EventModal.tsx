"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { MailOpenIcon } from "lucide-react"

import { Dialog, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/dialog"

// checkVisibility() is false inside a hidden (display: none) route; jsdom lacks it.
const isVisible = (element: HTMLElement) => element.checkVisibility?.() ?? true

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
  const [open, setOpen] = useState(true)
  // The event's address, kept when the modal is closed.
  const closedPath = useRef<string | null>(null)
  // Next hides a route it leaves instead of unmounting it (Activity), so this
  // dialog keeps its closed state: opening the same event again from the list
  // would change the URL and show nothing. Each time the route is shown, it opens.
  useLayoutEffect(() => {
    // What had focus when the modal was shown: the event's link in the list.
    const active = document.activeElement
    const opener = active instanceof HTMLElement && active !== document.body ? active : null
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once per showing, before paint
    setOpen(true)
    // Closing returns focus there. After a sign-up has refreshed the page the
    // dialog can't: it is unmounted while the list behind it is still hidden,
    // and focus is left on the page body. So this keeps trying until the link
    // takes it (for up to two seconds, and only while focus is lost).
    return () => {
      let tries = 0
      const restore = () => {
        const current = document.activeElement
        // Lost: on the body, hidden, or still in this closing dialog.
        const lost =
          !(current instanceof HTMLElement) ||
          current === document.body ||
          !isVisible(current) ||
          current.closest("[data-closed]") !== null
        if (!opener?.isConnected || !lost || tries++ > 20) return
        if (isVisible(opener)) opener.focus({ preventScroll: true })
        setTimeout(restore, 100)
      }
      requestAnimationFrame(restore)
    }
  }, [])

  // Closed but still shown: the list is on its way back, which takes a round trip after a
  // sign-up refreshed the page. Opening this event again meanwhile lands on the route that is
  // already shown, so Next never hides and shows it again and the effect above can't reopen it.
  useEffect(() => {
    if (open) return
    function reopen(event: MouseEvent) {
      // Only a link the app navigates with (Next's Link cancels the browser's own navigation).
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null
      if (!event.defaultPrevented || !(link instanceof HTMLAnchorElement)) return
      if (new URL(link.href).pathname === closedPath.current) setOpen(true)
    }
    document.addEventListener("click", reopen)
    return () => document.removeEventListener("click", reopen)
  }, [open])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return
        closedPath.current = window.location.pathname
        setOpen(false)
        router.back()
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
