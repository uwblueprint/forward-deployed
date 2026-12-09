import Link from "next/link"

import { LocationPill } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import type { Event } from "@/lib/adapters/types"

import { formatEventDay, formatEventTimeRange } from "../utils/formatEvent"
import { CapacityChip } from "./CapacityChip"
import { EventThumbnail } from "./EventThumbnail"
import { StaffEventStatusChip } from "./StaffEventStatusChip"

export type StaffEventCardProps = {
  event: Event
  now: number
}

/** One event on the staff Events page in tile view (Figma "Event Management" events list). */
export function StaffEventCard({ event, now }: StaffEventCardProps) {
  const titleId = `staff-event-${event.id}`

  return (
    <article aria-labelledby={titleId} className="flex gap-4 rounded-xl border bg-card p-3 text-card-foreground">
      <EventThumbnail className="hidden sm:flex" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <p className="text-caption-md text-muted-foreground">
            <span className="text-foreground">{formatEventDay(event)}</span> {formatEventTimeRange(event)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={titleId} className="min-w-0 truncate text-header-sm">
              {event.title}
            </h3>
            {/* The frames only draw published events; the rest need saying. */}
            {event.status !== "published" && <StaffEventStatusChip event={event} now={now} />}
          </div>
        </div>
        <LocationPill location={event.location} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CapacityChip event={event} />
          <Link
            href={`/admin/events/${event.id}`}
            aria-label={`Manage Event: ${event.title}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Manage Event
          </Link>
        </div>
      </div>
    </article>
  )
}
