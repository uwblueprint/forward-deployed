import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"

import type { ApplicationSummary } from "../api/applicationReview"

export type ApplicationsOverviewProps = {
  applications: ApplicationSummary[]
}

/**
 * Figma "Volunteer CRM home": the Applications cards above the directory.
 * "New" counts applications waiting for a decision and opens the queue
 * narrowed to them. Figma's "In Progress 8/20" card counts applications in
 * review, a status we don't store, so it is left out.
 */
export function ApplicationsOverview({ applications }: ApplicationsOverviewProps) {
  const waiting = applications.filter((application) => application.status === "pending").length

  return (
    <section aria-labelledby="applications-overview-heading" className="flex flex-col gap-3">
      <h2 id="applications-overview-heading" className="text-header-sm">
        Applications
      </h2>
      <div className="flex flex-wrap gap-4">
        <Link
          href="/admin/applications?status=pending"
          aria-label={`New: ${waiting}. Review`}
          className="group flex w-60 flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-slightly-elevated transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="text-body-md text-muted-foreground">New</span>
            <span className="inline-flex items-center gap-1 text-caption-sm text-brand group-hover:underline">
              Review
              <ArrowRightIcon aria-hidden className="size-3" />
            </span>
          </span>
          <span className="text-header-lg text-foreground tabular-nums">{waiting}</span>
        </Link>
      </div>
    </section>
  )
}
