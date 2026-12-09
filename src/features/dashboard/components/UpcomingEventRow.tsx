import { ArrowUpRightIcon, MapPinIcon } from "lucide-react"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"
import { formatEventTimeRange } from "@/features/events"

import type { UpcomingEvent } from "../api/upcomingEvents"

function mapsHref(location: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`
}

function volunteersLabel(event: Pick<UpcomingEvent, "capacity" | "registration_count">) {
  const registered = event.registration_count ?? 0
  if (event.capacity != null) return `${registered}/${event.capacity} Volunteers`
  return registered === 1 ? "1 Volunteer" : `${registered} Volunteers`
}

export function UpcomingEventRow({ event }: { event: UpcomingEvent }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col">
        <span className="text-caption-md text-muted-foreground">{formatEventTimeRange(event)}</span>
        <span className="text-body-md font-medium text-foreground">{event.title}</span>
      </div>
      {event.location && (
        <div className="flex h-10 items-center gap-2 rounded-md bg-muted p-2">
          <MapPinIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="flex-1 truncate text-caption-md text-foreground">{event.location}</span>
          <Link
            href={mapsHref(event.location)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${event.location} in Google Maps (opens in a new tab)`}
            className={buttonVariants({ variant: "outline", size: "icon-sm" })}
          >
            <ArrowUpRightIcon />
          </Link>
        </div>
      )}
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-info-muted px-3 py-1 text-caption-md font-medium text-info">
          {volunteersLabel(event)}
        </span>
        {/* TODO(FOR-108): link to this event's own admin detail page once one exists. */}
        <Link href="/admin/events" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Manage Event
        </Link>
      </div>
    </div>
  )
}
