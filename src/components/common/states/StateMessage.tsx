import type { ComponentType, ReactNode } from "react"

import { cn } from "@/lib/utils"

export type StateMessageProps = {
  title: string
  description?: ReactNode
  // Lucide icon component (not an element), e.g. `icon={InboxIcon}`. Not drawn by the card variant.
  icon?: ComponentType<{ className?: string }>
  // Usually a <Button />, or a <Button nativeButton={false} render={<Link href="..." />} /> for navigation.
  action?: ReactNode
  // Heading level for the title. h2 inside a page; h1 when the state is the whole page.
  titleAs?: "h1" | "h2" | "h3"
  /**
   * "dashed": centred text and icon in a dashed outline (default).
   * "card": the Figma state card (Admin Dashboard "First use", "Data unavailable"):
   * a solid card with a large left-aligned title and the action underneath.
   */
  variant?: "dashed" | "card"
  // Card variant only: which side the action sits on (Figma: "Create Event" left, "Try again" right).
  actionAlign?: "start" | "end"
  className?: string
}

// Private layout shared by EmptyState and ErrorState: title, description, and an
// optional action, in one of two looks. Not exported from the barrel.
export function StateMessage({
  title,
  description,
  icon: Icon,
  action,
  titleAs: Title = "h2",
  variant = "dashed",
  actionAlign = "start",
  className,
  ...rest
}: StateMessageProps & Omit<React.ComponentProps<"div">, keyof StateMessageProps>) {
  if (variant === "card") {
    return (
      <div
        data-variant="card"
        // 196px tall in Figma whatever the copy, with the action at the bottom.
        className={cn("flex min-h-49 w-full flex-col gap-4 rounded-xl border bg-card p-8 text-left", className)}
        {...rest}
      >
        <div className="flex flex-col gap-1">
          <Title className="text-header-lg text-foreground">{title}</Title>
          {/* div, not p: description is a ReactNode and may hold block content. */}
          {description && <div className="text-body-md text-foreground">{description}</div>}
        </div>
        {action && (
          <div
            className={cn(
              "mt-auto flex flex-wrap items-center gap-2",
              actionAlign === "end" ? "justify-end" : "justify-start"
            )}
          >
            {action}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        "flex w-full flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-6 py-12 text-center",
        className
      )}
      {...rest}
    >
      {Icon && (
        <span
          aria-hidden
          className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-5"
        >
          <Icon />
        </span>
      )}
      <div className="flex max-w-sm flex-col gap-1">
        <Title className="text-base font-medium text-foreground">{title}</Title>
        {/* div, not p: description is a ReactNode and may hold block content. */}
        {description && <div className="text-body-sm text-muted-foreground">{description}</div>}
      </div>
      {action && <div className="flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  )
}
