"use client"

import Link from "next/link"
import { useId, useState } from "react"

import { Pagination } from "@/components/common/pagination"
import { cn } from "@/lib/utils"

import type { ApplicationSummary } from "../api/applicationReview"
import { applicantName, daysSince, formatDaysAgo, isOverdue } from "./format"

export type ApplicantsListProps = {
  /** The queue as listApplications returns it: new first, oldest first. */
  applications: ApplicationSummary[]
  /** The application open on the page, highlighted in the list. */
  currentId: string
  /** The request's time, read on the server. */
  now: number
  pageSize?: number
}

/**
 * Figma "Application Management" right panel: every applicant, to step
 * through without deciding. "Last applied" is how long ago they applied; a
 * new application waiting too long reads in red.
 */
export function ApplicantsList({ applications, currentId, now, pageSize = 20 }: ApplicantsListProps) {
  const pageCount = Math.max(1, Math.ceil(applications.length / pageSize))
  // Open on the page that holds the current applicant.
  const [page, setPage] = useState(() => {
    const index = applications.findIndex((a) => a.id === currentId)
    return index === -1 ? 1 : Math.floor(index / pageSize) + 1
  })
  const shown = applications.slice((page - 1) * pageSize, page * pageSize)
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className="overflow-hidden rounded-xl border border-border bg-background">
      <div className="flex items-baseline justify-between gap-3 border-b border-border bg-muted px-3 py-2.5">
        <div className="flex items-baseline gap-2">
          <h2 id={headingId} className="text-header-sm">
            Applicants
          </h2>
          <span className="text-caption-sm text-muted-foreground">{applications.length} total</span>
        </div>
        <span aria-hidden className="text-caption-sm text-muted-foreground">
          Last applied
        </span>
      </div>

      {applications.length === 0 ? (
        <p className="px-4 py-6 text-body-sm text-muted-foreground">No applications yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {shown.map((application) => {
            const current = application.id === currentId
            const age = formatDaysAgo(daysSince(application.submittedAt, now))
            const overdue = isOverdue(application, now)
            return (
              <li key={application.id}>
                <Link
                  href={`/admin/applications/${application.id}`}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between gap-3 px-4 py-2 text-body-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    current && "bg-selected"
                  )}
                >
                  <span className="min-w-0 truncate">{applicantName(application)}</span>
                  <span
                    className={cn(
                      "shrink-0 text-caption-sm tabular-nums",
                      overdue ? "text-danger" : "text-muted-foreground"
                    )}
                  >
                    <span className="sr-only">applied </span>
                    {age}
                    {/* The red says it to sighted reviewers; this says it to everyone else. */}
                    {overdue && <span className="sr-only">, waiting too long</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {pageCount > 1 && (
        <div className="flex justify-center border-t border-border bg-muted px-2 py-2">
          <Pagination page={page} pageCount={pageCount} siblingCount={0} onPageChange={setPage} />
        </div>
      )}
    </section>
  )
}
