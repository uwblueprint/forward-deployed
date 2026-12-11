"use client"

import type { LucideIcon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, ModalContent, ModalHeader, ModalTitle } from "@/components/ui/dialog"

/**
 * A manage-page button that opens the modal of the same name. The modal's
 * body mounts only while it is open, so each opening starts fresh.
 */
export function ModalButton({
  label,
  icon: Icon,
  variant = "outline",
  className,
  children,
}: {
  label: string
  icon: LucideIcon
  variant?: "default" | "outline"
  /** The modal's width. */
  className?: string
  /** The modal's body and footer; `close` shuts it. */
  children: (close: () => void) => React.ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button type="button" variant={variant} onClick={() => setOpen(true)}>
        <Icon aria-hidden data-icon="inline-start" />
        {label}
      </Button>
      {open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(false)}>
          <ModalContent className={className}>
            <ModalHeader>
              <ModalTitle>{label}</ModalTitle>
            </ModalHeader>
            {children(() => setOpen(false))}
          </ModalContent>
        </Dialog>
      )}
    </>
  )
}
