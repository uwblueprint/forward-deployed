import Link from "next/link"
import { DownloadIcon } from "lucide-react"

import { PageHeader } from "@/components/common/data-display/PageHeader"
import { MetricCard } from "@/components/common/metrics"
import { EmptyState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatEventDay } from "@/features/events/utils/formatEvent"

import type { AnalyticsReport } from "../api/report"
import { formatHours } from "../utils/csv"

/** Figma "Reporting & Analytics": three totals and the completed-events table. */
export function AnalyticsReportView({ report }: { report: AnalyticsReport }) {
  const { completedEvents, registeredVolunteers, volunteerHours } = report

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reporting & Analytics"
        actions={
          completedEvents.length > 0 && (
            // A plain link, not next/link: the response is a file download. No "download"
            // attribute, or a failed request would be saved as the report.
            <a href="/admin/analytics/export" className={buttonVariants({ variant: "secondary" })}>
              <DownloadIcon aria-hidden /> Export report
            </a>
          )
        }
      />

      <div className="flex flex-wrap gap-4">
        <MetricCard label="Completed events" value={completedEvents.length} href="/admin/events" />
        <MetricCard label="Registered volunteers" value={registeredVolunteers} href="/admin/volunteers" />
        <MetricCard label="Volunteer hours" value={formatHours(volunteerHours)} href="/admin/events" />
      </div>

      <section aria-labelledby="completed-events" className="flex flex-col gap-3">
        <h2 id="completed-events" className="text-header-sm">
          Completed events
        </h2>
        {completedEvents.length === 0 ? (
          <EmptyState
            title="No completed events yet"
            description="Events show up here once they are marked completed."
          />
        ) : (
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Volunteers</TableHead>
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {completedEvents.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="max-w-64 truncate font-medium">{event.title}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatEventDay(event)}</TableCell>
                    <TableCell className="max-w-56 truncate text-muted-foreground">{event.location ?? "-"}</TableCell>
                    <TableCell>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-caption-sm text-muted-foreground">
                        Completed
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {event.capacity == null ? event.registered : `${event.registered} / ${event.capacity}`}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/admin/events/${event.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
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
