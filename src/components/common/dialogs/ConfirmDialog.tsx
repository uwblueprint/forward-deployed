"use client"

import type { ReactElement, ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

type ConfirmDialogProps = {
  /** The button that opens it. Leave out to open it yourself with `open`. */
  trigger?: ReactElement
  open?: boolean
  onOpenChange?: (open: boolean) => void
  title: ReactNode
  description: ReactNode
  /** Between the text and the buttons, e.g. why the last try failed. */
  children?: ReactNode
  cancelLabel: ReactNode
  cancelDisabled?: boolean
  confirmLabel: ReactNode
  confirmVariant?: "default" | "destructive"
  /** Disables the confirm button while the action runs. */
  pending?: boolean
  onConfirm: () => void
  className?: string
}

/** "Are you sure?" before an action: a title, what will happen, Cancel and the action. */
export function ConfirmDialog({
  trigger,
  open,
  onOpenChange,
  title,
  description,
  children,
  cancelLabel,
  cancelDisabled,
  confirmLabel,
  confirmVariant = "default",
  pending,
  onConfirm,
  className,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className={className}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={cancelDisabled} />}>
            {cancelLabel}
          </DialogClose>
          <Button type="button" variant={confirmVariant} disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
