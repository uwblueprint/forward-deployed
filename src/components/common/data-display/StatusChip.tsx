import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

export type StatusTone = "info" | "success" | "warning" | "danger" | "neutral"

// Background and text pairs from the semantic colour tokens in globals.css.
const TONES: Record<StatusTone, string> = {
  info: "bg-info-muted text-info",
  success: "bg-success-muted text-success",
  warning: "bg-warning-muted text-warning",
  danger: "bg-destructive-muted text-destructive",
  neutral: "bg-muted text-muted-foreground",
}

export type StatusChipProps = {
  tone: StatusTone
  icon?: LucideIcon
  children: React.ReactNode
  className?: string
}

/** A status as a tinted pill with an optional icon (Figma "Volunteer CRM" status chips). */
export function StatusChip({ tone, icon: Icon, children, className }: StatusChipProps) {
  return (
    <span
      data-slot="status-chip"
      data-tone={tone}
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {Icon && <Icon aria-hidden className="size-3.5" />}
      {children}
    </span>
  )
}
