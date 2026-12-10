import Link from "next/link"

import { StatusChip } from "@/components/common/data-display"
import { cn } from "@/lib/utils"

export type MetricCardBadge = {
  label: string
  href: string
}

export type MetricCardProps = {
  label: string
  value: number | string
  /** Where the whole card links to. Without it the card is a plain tile. */
  href?: string
  badge?: MetricCardBadge
  className?: string
}

/**
 * A single KPI tile: with `href` the whole card links there; an optional badge (e.g.
 * "N Awaiting Review") is a second, independent link layered on top. It's a
 * sibling of the card's own <Link>, not nested inside it - HTML forbids
 * nested <a> tags, so the badge can't live inside the card's anchor.
 *
 * <MetricCard label="Upcoming Events" value={3} href="/admin/events" />
 * <MetricCard label="Volunteers" value={12} href="/admin/volunteers"
 *   badge={{ label: "2 Awaiting Review", href: "/admin/applications" }} />
 */
// Figma "Metric card" (Admin Dashboard, Reporting): 242 wide, 88 tall, bg/primary, 1px
// border/subtle, 8px radius, slightly-elevated shadow; 12px in from the edge (border included).
const TILE = "flex flex-col gap-2 rounded-xl border border-border bg-card p-[11px] shadow-slightly-elevated"

export function MetricCard({ label, value, href, badge, className }: MetricCardProps) {
  const content = (
    <>
      {/* With a badge the label row is the chip's 24px. */}
      <span className={cn("text-caption-sm text-muted-foreground", badge && "min-h-6")}>{label}</span>
      <span className="text-header-lg text-foreground">{value}</span>
    </>
  )

  return (
    <div className={cn("relative w-[242px]", className)} data-slot="metric-card">
      {href ? (
        <Link href={href} className={cn(TILE, "transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50")}>
          {content}
        </Link>
      ) : (
        <div className={TILE}>{content}</div>
      )}
      {badge && (
        // Figma chip, type Brand.
        <StatusChip tone="brand" href={badge.href} className="absolute top-3 right-3">
          {badge.label}
        </StatusChip>
      )}
    </div>
  )
}
