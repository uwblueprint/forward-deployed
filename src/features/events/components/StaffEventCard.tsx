import Link from "next/link"

import { LocationPill } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import type { Event } from "@/lib/adapters/types"
import { publicFileUrl } from "@/lib/storage"

import { formatEventDay } from "../utils/formatEvent"
import { formatCompactTimeRange } from "../utils/formatStaffEvent"
import { CapacityChip } from "./CapacityChip"
import { EventThumbnail } from "./EventThumbnail"
import { StaffEventStatusChip } from "./StaffEventStatusChip"

export type StaffEventCardProps = {
  event: Event
  now: number
}

/**
 * One event on the staff Events page in tile view (Figma "Event Management"
 * events list, 2nd iteration): 124px cover, day and time, title, the host
 * when one is named, place, sign-ups against capacity, and Manage Event.
 * Events without a cover keep the neutral tile.
 */
export function StaffEventCard({ event, now }: StaffEventCardProps) {
  const titleId = `staff-event-${event.id}`

  return (
    <article
      aria-labelledby={titleId}
      className="flex gap-4 rounded-xl border border-border bg-card p-4 text-card-foreground"
    >
      <EventThumbnail
        src={publicFileUrl("event-covers", event.cover_image_path)}
        className="hidden size-31 rounded-sm sm:flex"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col">
          <p className="flex flex-wrap gap-x-2 text-body-sm text-muted-foreground">
            <span className="text-foreground">{formatEventDay(event)}</span>
            <span>{formatCompactTimeRange(event)}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={titleId} className="min-w-0 truncate text-header-sm">
              {event.title}
            </h3>
            {/* The frames only draw published events; the rest need saying. */}
            {event.status !== "published" && <StaffEventStatusChip event={event} now={now} />}
          </div>
          {event.host_name && <p className="truncate text-body-sm text-tertiary-foreground">{event.host_name}</p>}
        </div>
        <LocationPill location={event.location} className="min-h-10 rounded-sm p-2 text-body-sm" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CapacityChip event={event} />
          <Link
            href={`/admin/events/${event.id}`}
            aria-label={`Manage Event: ${event.title}`}
            className={buttonVariants({ variant: "outline" })}
          >
            Manage Event
          </Link>
        </div>
      </div>
    </article>
  )
}
