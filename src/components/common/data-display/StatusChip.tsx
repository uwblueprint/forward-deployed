import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import { cva } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * Figma "chip" types: Default = neutral, Brand = brand, Info = info, Success =
 * success, Incomplete = warning, Error = danger.
 */
export type StatusTone = "neutral" | "brand" | "info" | "success" | "warning" | "danger"

/** Figma chip sizes: Small 24px, Base 32px, Large 40px. */
export type StatusChipSize = "sm" | "md" | "lg"

// Every size uses the extra/Button text style (14/24 Medium), a 6px gap and 12px icons.
const statusChipVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full text-button whitespace-nowrap [&_svg]:pointer-events-none [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "bg-secondary text-muted-foreground",
        brand: "bg-selected text-brand",
        info: "bg-info-muted text-info",
        success: "bg-success-muted text-success",
        warning: "bg-warning-muted text-warning",
        danger: "bg-destructive-muted text-danger",
      },
      size: {
        sm: "h-6 px-2",
        md: "h-8 px-3",
        lg: "h-10 px-4",
      },
    },
    defaultVariants: {
      tone: "neutral",
      size: "sm",
    },
  }
)

export type StatusChipProps = {
  /** Defaults to neutral (Figma "Default"). */
  tone?: StatusTone
  /** Defaults to sm (24px). */
  size?: StatusChipSize
  /** Leading icon. Decorative: the label always says the status in words. */
  icon?: LucideIcon
  trailingIcon?: LucideIcon
  /** Renders the chip as a link. */
  href?: string
  children: React.ReactNode
  className?: string
}

/**
 * The one pill in the app (Figma "chip"): a status, count or tag as a tinted
 * label with optional leading and trailing icons. The words carry the meaning;
 * the tone only reinforces it.
 */
export function StatusChip({
  tone = "neutral",
  size = "sm",
  icon: Icon,
  trailingIcon: TrailingIcon,
  href,
  children,
  className,
}: StatusChipProps) {
  const content = (
    <>
      {Icon && <Icon aria-hidden />}
      {children}
      {TrailingIcon && <TrailingIcon aria-hidden />}
    </>
  )
  const shared = {
    "data-slot": "status-chip",
    "data-tone": tone,
    "data-size": size,
  }

  if (href) {
    return (
      <Link
        {...shared}
        href={href}
        className={cn(
          statusChipVariants({ tone, size }),
          "underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50",
          className
        )}
      >
        {content}
      </Link>
    )
  }

  return (
    <span {...shared} className={cn(statusChipVariants({ tone, size }), className)}>
      {content}
    </span>
  )
}

export { statusChipVariants }
