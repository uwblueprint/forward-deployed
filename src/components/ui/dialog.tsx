"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

/*
 * Two layouts share the Dialog root, trigger, close, title and description:
 *
 * - DialogContent: the small centred box (Figma `dialog` / `alter dialog`). Header, then
 *   content, then right-aligned buttons, all inside 16px padding.
 * - ModalContent: the Figma `modal`, built from a heading band, a canvas body and a footer
 *   bar, in two widths:
 *
 *   <Dialog>
 *     <ModalContent size="compact">
 *       <ModalHeader icon={<SettingsIcon />}><ModalTitle>Settings</ModalTitle></ModalHeader>
 *       <ModalBody>...</ModalBody>
 *       <ModalFooter>
 *         <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
 *         <Button>Save changes</Button>
 *       </ModalFooter>
 *     </ModalContent>
 *   </Dialog>
 *
 * For a panel docked to the side of the screen, use Sheet (the Figma `Flyout`).
 */

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

// Scrim behind every dialog, modal and flyout (`--scrim` in globals.css).
function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-scrim duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

// The close (x) button: Figma's 32px ghost icon-button with a 16px x.
function DialogCloseIconButton({
  className,
  ...props
}: DialogPrimitive.Close.Props) {
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      render={<Button variant="ghost" size="icon" className={className} />}
      {...props}
    >
      <XIcon aria-hidden />
      <span className="sr-only">Close</span>
    </DialogPrimitive.Close>
  )
}

const POPUP_ANIMATION =
  "duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"

// Figma `dialog` is unthemed (raw white, slate border, radius 6, padding 24). It follows
// the Spacing page rule for dialogs and smaller modals instead: radius 8, padding 16,
// the `elevated` shadow, a border/subtle edge, and the 400px width of the compact modal.
function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-popover p-4 text-body-sm text-popover-foreground shadow-elevated sm:max-w-100 has-[>[data-slot=dialog-close]]:*:data-[slot=dialog-header]:pr-8",
          POPUP_ANIMATION,
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogCloseIconButton className="absolute top-3 right-3" />
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

// Figma `dialog` / `alter dialog`: the buttons sit right-aligned at the end of the
// content, 8px apart, with no band behind them (the band is ModalFooter).
function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

// Figma: Header Small, 16/24 medium.
function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-header-sm text-foreground", className)}
      {...props}
    />
  )
}

// Figma: Body Medium, 16/24 regular, text/secondary.
function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-body-md text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

// Figma `modal`: radius 16, border/subtle, clipped, canvas fill. Default is 723 wide
// with the `pop-out` shadow (a large modal); Compact is 400 wide with `elevated`.
const modalContentVariants = cva(
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-border bg-canvas text-body-sm text-foreground",
  {
    variants: {
      size: {
        default: "shadow-pop-out sm:max-w-[723px]",
        compact: "shadow-elevated sm:max-w-100",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

function ModalContent({
  className,
  size = "default",
  ...props
}: DialogPrimitive.Popup.Props & VariantProps<typeof modalContentVariants>) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="modal-content"
        data-size={size}
        className={cn(modalContentVariants({ size }), POPUP_ANIMATION, className)}
        {...props}
      />
    </DialogPortal>
  )
}

// Figma modal heading: canvas band with a bottom border, padding 16, a 24px icon and the
// title 8px apart on the left, the close button in flow on the right.
function ModalHeader({
  className,
  icon,
  showCloseButton = true,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  /** A 24px icon before the title (decorative). */
  icon?: React.ReactNode
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="modal-header"
      className={cn(
        "flex shrink-0 items-center gap-2.5 border-b border-border bg-canvas p-4",
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
        {icon && (
          <span
            aria-hidden
            className="flex shrink-0 [&_svg:not([class*='size-'])]:size-6"
          >
            {icon}
          </span>
        )}
        {children}
      </div>
      {showCloseButton && <DialogCloseIconButton />}
    </div>
  )
}

// Figma modal title: Header Small 16/24 medium in text/secondary.
function ModalTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogTitle
      data-slot="modal-title"
      className={cn("min-w-0 truncate text-muted-foreground", className)}
      {...props}
    />
  )
}

// Figma modal body: canvas, padding 24. Scrolls when the modal reaches the screen height.
function ModalBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="modal-body"
      className={cn("min-h-0 flex-1 overflow-y-auto bg-canvas p-6", className)}
      {...props}
    />
  )
}

// Figma modal footer: bg/primary bar with a top border, padding 16, right-aligned buttons
// 10px apart.
function ModalFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="modal-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2.5 border-t border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogCloseIconButton,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
}
