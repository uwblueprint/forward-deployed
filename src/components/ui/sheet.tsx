"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

import { DialogCloseIconButton, DialogOverlay } from "@/components/ui/dialog"

/*
 * Figma `Flyout`: a tall panel on the right of the screen with a header band, a body and
 * a footer bar. It is a modal dialog (focus is trapped, Escape and the scrim close it).
 *
 *   <Sheet open={open} onOpenChange={setOpen}>
 *     <SheetContent size="sm">
 *       <SheetHeader icon={<PartyPopperIcon />} actions={<Button variant="outline" size="icon">…</Button>}>
 *         <SheetTitle>Create event</SheetTitle>
 *       </SheetHeader>
 *       <SheetBody fill="gradient">…</SheetBody>
 *       <SheetFooter>
 *         <SheetClose render={<Button variant="outline" size="lg" />}>Cancel</SheetClose>
 *         <Button size="lg">Register</Button>
 *       </SheetFooter>
 *     </SheetContent>
 *   </Sheet>
 */

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

// Figma Flyout: Large 1147 wide, Small 675, full height; radius 16, 1px border/subtle,
// clipped, `pop-out` shadow. It floats 8px in from the top, right and bottom edges.
const sheetContentVariants = cva(
  "fixed inset-y-2 right-2 z-50 flex w-[calc(100%-1rem)] flex-col overflow-hidden rounded-3xl border border-border bg-canvas text-body-sm text-foreground shadow-pop-out duration-200 outline-none data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-right data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-right",
  {
    variants: {
      size: {
        lg: "sm:max-w-[1147px]",
        sm: "sm:max-w-[675px]",
      },
    },
    defaultVariants: {
      size: "lg",
    },
  }
)

function SheetContent({
  className,
  size = "lg",
  ...props
}: SheetPrimitive.Popup.Props & VariantProps<typeof sheetContentVariants>) {
  return (
    <SheetPortal>
      <DialogOverlay data-slot="sheet-overlay" />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-size={size}
        className={cn(sheetContentVariants({ size }), className)}
        {...props}
      />
    </SheetPortal>
  )
}

// Figma `_flyout-header`: canvas band with a bottom border, pl 16, pr 8, py 8 (49px).
// Left: a 16px icon and the title, 8px apart. Right: optional bordered icon buttons
// (`actions`: expand, more) and the ghost close button, all 32px.
function SheetHeader({
  className,
  icon,
  actions,
  showCloseButton = true,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  /** A 16px icon before the title (decorative). */
  icon?: React.ReactNode
  /** Buttons placed before the close button, e.g. an expand icon-button. */
  actions?: React.ReactNode
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="sheet-header"
      className={cn(
        "flex min-h-12 shrink-0 items-center gap-2.5 border-b border-border bg-canvas py-2 pr-2 pl-4",
        className
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
        {icon && (
          <span
            aria-hidden
            className="flex shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            {icon}
          </span>
        )}
        {children}
      </div>
      {(actions || showCloseButton) && (
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          {showCloseButton && <DialogCloseIconButton />}
        </div>
      )}
    </div>
  )
}

// Figma flyout title: Body Small 14/24 regular, text/secondary.
function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("min-w-0 text-body-sm font-normal text-muted-foreground", className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-body-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

// Figma `_flyout-body`: padding 16 on canvas. Fill=Gradient adds a faint brand-blue wash
// that fades out a third of the way down.
const sheetBodyVariants = cva("min-h-0 flex-1 overflow-y-auto bg-canvas p-4", {
  variants: {
    fill: {
      canvas: "",
      gradient: "bg-linear-to-b from-brand/6 to-transparent to-35%",
    },
  },
  defaultVariants: {
    fill: "canvas",
  },
})

function SheetBody({
  className,
  fill = "canvas",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof sheetBodyVariants>) {
  return (
    <div
      data-slot="sheet-body"
      data-fill={fill}
      className={cn(sheetBodyVariants({ fill }), className)}
      {...props}
    />
  )
}

// Figma `_flyout-footer`: bg/primary bar with a top border, padding 16, content
// right-aligned 8px apart (a chip, then Cancel and the primary action).
function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        "flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-background p-4",
        className
      )}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
}
