import { ChevronLeftIcon, ChevronRightIcon, PartyPopperIcon } from "lucide-react"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { formatEventDay } from "@/features/events"

import { UpcomingEventRow } from "./UpcomingEventRow"
import type { UpcomingEvent } from "../api/upcomingEvents"

export type UpcomingEventsSectionProps = {
  events: UpcomingEvent[]
  page: number
  pageSize: number
  totalCount: number
}

// Consecutive runs share a day heading; the query already orders by starts_at,
// so this just has to notice when the heading text changes.
function groupByDay(events: UpcomingEvent[]) {
  const groups: { day: string; events: UpcomingEvent[] }[] = []
  for (const event of events) {
    const day = formatEventDay(event)
    const lastGroup = groups.at(-1)
    if (lastGroup?.day === day) lastGroup.events.push(event)
    else groups.push({ day, events: [event] })
  }
  return groups
}

export function UpcomingEventsSection({ events, page, pageSize, totalCount }: UpcomingEventsSectionProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const hasPrevious = page > 1
  const hasNext = page < totalPages

  return (
    <section aria-labelledby="upcoming-events" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="upcoming-events" className="text-header-md">
          Upcoming Events
        </h2>
        <Link href="/admin/events" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <PartyPopperIcon aria-hidden />
          All Events
        </Link>
      </div>

      {events.length === 0 ? (
        <p className="text-body-sm text-muted-foreground">
          {/* A page past the last one is empty even though there are events. */}
          {totalCount > 0 ? "No events on this page." : "No upcoming events."}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          {groupByDay(events).map((group) => (
            <div key={group.day} className="flex flex-col gap-2">
              <span className="text-caption-md text-muted-foreground">{group.day}</span>
              {/* Figma: one card per day, its events separated by rules. */}
              <div className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
                {group.events.map((event) => (
                  <UpcomingEventRow key={event.id} event={event} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {(totalPages > 1 || page > totalPages) && (
        <nav aria-label="Pagination" className="flex items-center justify-between">
          <span className="text-caption-md text-muted-foreground tabular-nums">
            Page {page} of {totalPages}
          </span>
          <div className="flex items-center gap-1">
            {hasPrevious ? (
              <Link
                href={`/admin/dashboard?page=${Math.min(page - 1, totalPages)}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <ChevronLeftIcon />
                Previous
              </Link>
            ) : (
              <button type="button" disabled className={buttonVariants({ variant: "outline", size: "sm" })}>
                <ChevronLeftIcon />
                Previous
              </button>
            )}
            {hasNext ? (
              <Link
                href={`/admin/dashboard?page=${page + 1}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Next
                <ChevronRightIcon />
              </Link>
            ) : (
              <button type="button" disabled className={buttonVariants({ variant: "outline", size: "sm" })}>
                Next
                <ChevronRightIcon />
              </button>
            )}
          </div>
        </nav>
      )}
    </section>
  )
}
