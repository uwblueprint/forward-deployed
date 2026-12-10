import { cn } from "@/lib/utils"

export type CountBadgeProps = {
  count: number
  /** Selected colours, e.g. on the active tab. The tab itself says it is selected. */
  selected?: boolean
  className?: string
}

/**
 * A small count pill beside a tab or menu label (Figma "number-status"). Figma
 * sets it in 11px Medium at 1.5 line height, outside the text styles.
 */
export function CountBadge({ count, selected = false, className }: CountBadgeProps) {
  return (
    <span
      data-slot="count-badge"
      data-selected={selected || undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full px-1 py-0.5 text-[0.6875rem]/[1.5] font-medium tabular-nums",
        selected ? "bg-selected text-info" : "bg-tertiary text-muted-foreground",
        className
      )}
    >
      {count}
    </span>
  )
}
