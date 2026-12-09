import Link from "next/link"

import { LocationPill } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import { formatEventTimeRange } from "@/features/events"

import type { UpcomingEvent } from "../api/upcomingEvents"

function volunteersLabel(event: Pick<UpcomingEvent, "capacity" | "registration_count">) {
  const registered = event.registration_count ?? 0
  if (event.capacity != null) return `${registered}/${event.capacity} Volunteers`
  return registered === 1 ? "1 Volunteer" : `${registered} Volunteers`
}

export function UpcomingEventRow({ event }: { event: UpcomingEvent }) {
  return (
    <div className="flex flex-col gap-2 p-4">
      <div className="flex flex-col">
        <span className="text-caption-md text-muted-foreground">{formatEventTimeRange(event)}</span>
        <span className="text-body-md font-medium text-foreground">{event.title}</span>
      </div>
      {event.location && <LocationPill location={event.location} />}
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-info-muted px-3 py-1 text-caption-md font-medium text-info">
          {volunteersLabel(event)}
        </span>
        <Link href={`/admin/events/${event.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Manage Event
        </Link>
      </div>
    </div>
  )
}
