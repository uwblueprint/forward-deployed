import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import type { ReactNode } from "react"

import { DISPLAY_TIME_ZONE } from "@/lib/format"

import type { ApplicationSummary } from "../api/applicationReview"

export type ApplicationsOverviewProps = {
  applications: ApplicationSummary[]
  /** The request's time, read on the server: which month "this month" is. */
  now: number
}

const monthFormat = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: DISPLAY_TIME_ZONE })

/** "2026-12" for an instant, in the organization's time zone. */
const monthOf = (time: number) => monthFormat.format(new Date(time))

/**
 * How far the organization has got with this month's applications: decided
 * (approved or rejected) out of all submitted this calendar month. We keep no
 * "in review" status, so Figma's "In Progress 8/20" card shows this instead.
 * Counts each volunteer's latest application, like the queue.
 */
export function monthlyReviewProgress(applications: Pick<ApplicationSummary, "status" | "submittedAt">[], now: number) {
  const month = monthOf(now)
  const thisMonth = applications.filter((application) => monthOf(Date.parse(application.submittedAt)) === month)
  return {
    decided: thisMonth.filter((application) => application.status !== "pending").length,
    total: thisMonth.length,
  }
}

function OverviewCard({
  href,
  title,
  label,
  caption,
  children,
}: {
  href: string
  title: string
  /** The card's whole meaning, for screen readers: the link's name. */
  label: string
  caption?: string
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className="group flex w-60 flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-slightly-elevated transition-colors outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-body-md text-muted-foreground">{title}</span>
        <span className="inline-flex items-center gap-1 text-caption-sm text-brand group-hover:underline">
          Review
          <ArrowRightIcon aria-hidden className="size-3" />
        </span>
      </span>
      <span className="text-header-lg text-foreground tabular-nums">{children}</span>
      {caption && <span className="text-caption-sm text-muted-foreground">{caption}</span>}
    </Link>
  )
}

/**
 * Figma "Volunteer CRM home": the Applications cards above the directory.
 * "Reviewed" stands where Figma draws "In Progress 8/20" (see
 * monthlyReviewProgress) and opens the whole queue; "New" counts applications
 * waiting for a decision and opens the queue narrowed to them.
 */
export function ApplicationsOverview({ applications, now }: ApplicationsOverviewProps) {
  const waiting = applications.filter((application) => application.status === "pending").length
  const { decided, total } = monthlyReviewProgress(applications, now)

  return (
    <section aria-labelledby="applications-overview-heading" className="flex flex-col gap-3">
      <h2 id="applications-overview-heading" className="text-header-sm">
        Applications
      </h2>
      <div className="flex flex-wrap gap-4">
        <OverviewCard
          href="/admin/applications"
          title="Reviewed"
          caption="This month"
          label={`Reviewed this month: ${decided} of ${total} applications. Review`}
        >
          {decided}/{total}
        </OverviewCard>
        <OverviewCard href="/admin/applications?status=pending" title="New" label={`New: ${waiting}. Review`}>
          {waiting}
        </OverviewCard>
      </div>
    </section>
  )
}
