import Link from "next/link"

import { LocationPill, StatusChip } from "@/components/common/data-display"
import type { Event } from "@/lib/adapters/types"
import { cn } from "@/lib/utils"

import { formatEventDay } from "../utils/formatEvent"
import { formatCompactTimeRange } from "../utils/formatStaffEvent"
import { eventCoverUrl, isEventOver } from "../utils/volunteerEvents"
import { EventStatusChip, eventChip } from "./EventStatusChip"
import { EventThumbnail } from "./EventThumbnail"

interface EventDiscoveryCardProps {
  event: Event
  /** False for a pending/rejected volunteer or one with no profile: they can browse but not register. */
  eligible: boolean
  now: number
  /** The volunteer holds a spot at this event. */
  registered?: boolean
  /** Staff marked the volunteer attended. */
  attended?: boolean
  /** The volunteer cancelled their own registration (Your Registered Events, Cancelled). */
  withdrawn?: boolean
  /** Their sign-up waits for staff (in review, or on the waitlist). */
  pending?: boolean
  /** Staff turned their sign-up down. */
  rejected?: boolean
}

/**
 * Figma "Event-discovery-card" (Event open / Event completed, Desktop and Mobile).
 * The title links to /events/[id], which opens as a modal over the list; the link
 * covers the card, and the map button sits above it. On a phone the date line runs
 * across the top and the card is edge to edge; from sm up the image sits on the left.
 */
export function EventDiscoveryCard({
  event,
  eligible,
  now,
  registered = false,
  attended = false,
  withdrawn = false,
  pending = false,
  rejected = false,
}: EventDiscoveryCardProps) {
  const chip = eventChip(event, now, { eligible, registered, attended, withdrawn, pending, rejected })
  const over = isEventOver(event, now)

  return (
    <article
      data-over={over || undefined}
      className={cn(
        "relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 bg-card p-4 text-card-foreground transition-colors hover:bg-accent has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50 sm:rounded-xl sm:border",
        over && "bg-muted hover:bg-muted"
      )}
    >
      <p
        className={cn(
          "col-span-2 text-body-sm text-muted-foreground sm:col-span-1 sm:col-start-2",
          over && "text-tertiary-foreground"
        )}
      >
        <span className={cn("text-foreground", over && "text-muted-foreground")}>{formatEventDay(event)}</span>{" "}
        {formatCompactTimeRange(event)}
      </p>
      <EventThumbnail
        src={eventCoverUrl(event)}
        className={cn("row-start-2 sm:row-span-2 sm:row-start-1 sm:size-32", over && "opacity-60")}
      />
      <div className="col-start-2 row-start-2 flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 flex-col">
          <h3 className={cn("text-header-sm", over && "text-muted-foreground")}>
            <Link href={`/events/${event.id}`} className="outline-none after:absolute after:inset-0">
              {event.title}
            </Link>
          </h3>
          {/* Figma's registered cards name the host under the title ("Literary Lovers Society"). */}
          {event.host_name && (
            <p className={cn("truncate text-body-sm text-muted-foreground", over && "text-tertiary-foreground")}>
              {event.host_name}
            </p>
          )}
        </div>
        <LocationPill location={event.location} className={cn(over && "bg-transparent text-muted-foreground")} />
        <div className="flex flex-wrap items-center justify-end gap-2">
          {event.category && <StatusChip className="mr-auto">{event.category}</StatusChip>}
          <EventStatusChip chip={chip} bare={chip.kind === "completed"} />
        </div>
      </div>
    </article>
  )
}
