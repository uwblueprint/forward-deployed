import Link from "next/link"
import { DownloadIcon } from "lucide-react"

import { PageHeader, StatusChip } from "@/components/common/data-display"
import { MetricCard } from "@/components/common/metrics"
import { EmptyState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatEventDay } from "@/features/events"
import { formatImpactHours } from "@/lib/hours"
import { cn } from "@/lib/utils"

import type { AnalyticsReport } from "../api/report"

// Event Management's Past Events tab, where completed events are listed.
const PAST_EVENTS_HREF = "/admin/events?view=past"

// Figma "Reporting / Completed event row": 46px header, 54px rows, 14px cell padding.
const HEAD = "h-11.5 px-3.5"
const CELL = "h-13.5 px-3.5"

/** Figma "Reporting & Analytics": three totals and the completed-events table. */
export function AnalyticsReportView({ report }: { report: AnalyticsReport }) {
  const { completedEvents, registeredVolunteers, volunteerHours } = report

  return (
    // Cancels the shell's 24px padding for Figma's 32px, so the wash below reaches the edges.
    <div className="relative isolate -m-4 flex flex-col gap-4 p-4 md:-m-6 md:p-8">
      {/* Figma: a faint brand wash behind the top of the page, gone by about 130px. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-32 bg-linear-to-b from-primary/8 to-transparent"
      />
      <PageHeader
        title="Reporting & Analytics"
        actions={
          completedEvents.length > 0 && (
            // A plain link, not next/link: the response is a file download. No "download"
            // attribute, or a failed request would be saved as the report.
            <a href="/admin/analytics/export" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <DownloadIcon aria-hidden /> Export report
            </a>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        <MetricCard label="Completed events" value={completedEvents.length} href={PAST_EVENTS_HREF} />
        <MetricCard label="Registered volunteers" value={registeredVolunteers} href="/admin/volunteers" />
        <MetricCard label="Volunteer hours" value={formatImpactHours(volunteerHours)} href={PAST_EVENTS_HREF} />
      </div>

      <section aria-labelledby="completed-events" className="mt-1 flex flex-col">
        <h2 id="completed-events" className="text-header-sm">
          Completed events
        </h2>
        {completedEvents.length === 0 ? (
          <EmptyState
            className="mt-3"
            title="No completed events yet"
            description="Events show up here once they are marked completed."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className={HEAD}>Event</TableHead>
                  <TableHead className={HEAD}>Date</TableHead>
                  <TableHead className={HEAD}>Location</TableHead>
                  <TableHead className={HEAD}>Status</TableHead>
                  <TableHead className={HEAD}>Volunteers</TableHead>
                  <TableHead className={HEAD}>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {completedEvents.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className={cn(CELL, "max-w-64 truncate font-medium")}>{event.title}</TableCell>
                    <TableCell className={CELL}>{formatEventDay(event)}</TableCell>
                    <TableCell className={cn(CELL, "max-w-56 truncate")}>{event.location ?? "-"}</TableCell>
                    <TableCell className={CELL}>
                      {/* Figma "Reporting / Completed status": stone/200 pill, 12px text. */}
                      <StatusChip tone="neutral" className="bg-tertiary text-caption-sm">
                        Completed
                      </StatusChip>
                    </TableCell>
                    <TableCell className={CELL}>
                      {event.capacity == null ? event.registered : `${event.registered} / ${event.capacity}`}
                    </TableCell>
                    <TableCell className={cn(CELL, "text-right")}>
                      <Link href={`/admin/events/${event.id}`} className={buttonVariants({ variant: "outline" })}>
                        Manage Event
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  )
}
