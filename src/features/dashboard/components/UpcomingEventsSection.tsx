import { PartyPopperIcon } from "lucide-react"
import Link from "next/link"

import { Pagination } from "@/components/common/pagination"
import { buttonVariants } from "@/components/ui/button"

import { UpcomingEventRow } from "./UpcomingEventRow"
import type { UpcomingEvent } from "../api/upcomingEvents"
import { formatDayHeading } from "../utils/formatDay"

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
    const day = formatDayHeading(event.starts_at)
    const lastGroup = groups.at(-1)
    if (lastGroup?.day === day) lastGroup.events.push(event)
    else groups.push({ day, events: [event] })
  }
  return groups
}

export function UpcomingEventsSection({ events, page, pageSize, totalCount }: UpcomingEventsSectionProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <section aria-labelledby="upcoming-events" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="upcoming-events" className="text-header-md">
          Upcoming Events
        </h2>
        <Link href="/admin/events" className={buttonVariants({ variant: "outline" })}>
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
        <div className="flex flex-col gap-4">
          {groupByDay(events).map((group) => (
            <div key={group.day} className="flex flex-col gap-2.5">
              <h3 className="text-body-sm font-normal text-muted-foreground">{group.day}</h3>
              {/* Figma: one card per day, its events separated by rules. */}
              <div className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card shadow-slightly-elevated">
                {group.events.map((event) => (
                  <UpcomingEventRow key={event.id} event={event} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {(totalPages > 1 || page > totalPages) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-body-sm text-tertiary-foreground tabular-nums">
            Page {page} of {totalPages}
          </span>
          <Pagination page={page} pageCount={totalPages} getPageHref={(target) => `/admin/dashboard?page=${target}`} />
        </div>
      )}
    </section>
  )
}
