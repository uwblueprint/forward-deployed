import Link from "next/link"

import { cn } from "@/lib/utils"

export type MetricCardBadge = {
  label: string
  href: string
}

export type MetricCardProps = {
  label: string
  value: number | string
  href: string
  badge?: MetricCardBadge
  className?: string
}

/**
 * A single KPI tile: the whole card links to `href`; an optional badge (e.g.
 * "N Awaiting Review") is a second, independent link layered on top. It's a
 * sibling of the card's own <Link>, not nested inside it - HTML forbids
 * nested <a> tags, so the badge can't live inside the card's anchor.
 *
 * <MetricCard label="Upcoming Events" value={3} href="/admin/events" />
 * <MetricCard label="Volunteers" value={12} href="/admin/volunteers"
 *   badge={{ label: "2 Awaiting Review", href: "/admin/applications" }} />
 */
export function MetricCard({ label, value, href, badge, className }: MetricCardProps) {
  return (
    <div className={cn("relative w-[242px]", className)} data-slot="metric-card">
      <Link
        href={href}
        className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 shadow-xs outline-none transition-colors hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="text-caption-sm text-muted-foreground">{label}</span>
        <span className="text-header-lg text-foreground">{value}</span>
      </Link>
      {badge && (
        <Link
          href={badge.href}
          className="absolute top-3 right-3 rounded-full bg-selected px-2 py-0.5 text-caption-sm font-medium whitespace-nowrap text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {badge.label}
        </Link>
      )}
    </div>
  )
}
