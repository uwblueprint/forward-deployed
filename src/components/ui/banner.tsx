import * as React from "react"
import { CircleAlertIcon, XIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type BannerProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The message, one line of text where it fits. */
  children: React.ReactNode
  /** Defaults to alert-circle. Pass null for none. */
  icon?: LucideIcon | null
  /** A button after the text, e.g. a primary Base "View". */
  action?: React.ReactNode
  /** Shows a close button that calls this. */
  onDismiss?: () => void
  /** Accessible name of the close button. */
  dismissLabel?: string
}

/**
 * A full-width notice above a page's content (Figma "Banners"): bg/selected fill,
 * text/brand Body Medium text, an optional action button and close button. One
 * colour scheme only. Figma draws the border as blue/600 at 20% on the top, left
 * and bottom edges, a 6px radius and a 9px gap, none of them tokens.
 */
function Banner({
  children,
  icon: Icon = CircleAlertIcon,
  action,
  onDismiss,
  dismissLabel = "Dismiss",
  className,
  ...props
}: BannerProps) {
  return (
    <div
      data-slot="banner"
      className={cn(
        "flex min-h-12 w-full flex-wrap items-center gap-[9px] rounded-sm border border-r-0 border-primary/20 bg-selected px-4 py-2 text-body-md text-brand",
        className
      )}
      {...props}
    >
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      <p className="min-w-0 flex-1">{children}</p>
      {action}
      {onDismiss && (
        // Figma: a 40px icon button with no fill; pulled into the 8px padding so the banner stays 48px.
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className="-my-1 text-brand"
        >
          <XIcon aria-hidden />
        </Button>
      )}
    </div>
  )
}

export { Banner }
export type { BannerProps }
