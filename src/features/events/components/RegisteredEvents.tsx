import Link from "next/link"

import { EmptyState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import type { Event } from "@/lib/adapters/types"

import { EventCardGrid } from "./EventList"
import { isEventOver } from "../utils/volunteerEvents"

interface RegisteredEventsProps {
  /** getMyEvents' buckets: held spots before and after staff complete the event, and cancellations. */
  upcoming: Event[]
  completed: Event[]
  cancelled: Event[]
  attendedEventIds: readonly string[]
  /** Events in `upcoming` whose sign-up waits for staff ("In review", "On waitlist"). */
  pendingEventIds?: readonly string[]
  /** Events in `upcoming` whose sign-up staff turned down ("Not accepted"). */
  rejectedEventIds?: readonly string[]
  now: number
  /** Where "Find events" goes: the Discover tab. */
  discoverHref?: string
}

/**
 * Figma "Your Registered Events" tab: the events the volunteer holds a spot at,
 * then "Completed events" (greyed). Sign-ups waiting for staff or turned down
 * sit among the upcoming ones with their chip ("In review", "On waitlist",
 * "Not accepted") until the event is over. Cancellations follow under
 * "Cancelled events" (FOR-110): events the organizer called off, and spots the
 * volunteer gave up.
 */
export function RegisteredEvents({
  upcoming,
  completed,
  cancelled,
  attendedEventIds,
  pendingEventIds = [],
  rejectedEventIds = [],
  now,
  discoverHref = "/events",
}: RegisteredEventsProps) {
  const byStart = (a: Event, b: Event) => a.starts_at.localeCompare(b.starts_at)
  const waiting = (event: Event) => pendingEventIds.includes(event.id) || rejectedEventIds.includes(event.id)
  // An event that is over but not yet marked completed by staff is past, not upcoming.
  const current = upcoming.filter((event) => !isEventOver(event, now)).sort(byStart)
  // A sign-up nobody accepted didn't take part, so it isn't a completed event.
  const over = [...upcoming.filter((event) => isEventOver(event, now) && !waiting(event)), ...completed].sort((a, b) =>
    byStart(b, a)
  )
  const dropped = [...cancelled].sort(byStart)
  const registeredIds = [...upcoming, ...completed].filter((event) => !waiting(event)).map((event) => event.id)
  // In the cancelled bucket, an event still running means the volunteer cancelled, not the organizer.
  const withdrawnIds = cancelled.filter((event) => event.status !== "cancelled").map((event) => event.id)

  const findEvents = (
    <Link href={discoverHref} className={buttonVariants()}>
      Find events
    </Link>
  )

  if (current.length + over.length + dropped.length === 0) {
    return <EmptyState title="No registrations yet" description="Events you sign up for show up here." action={findEvents} />
  }

  const group = (id: string, title: string, events: Event[]) => (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-header-sm">
        {title}
      </h2>
      <EventCardGrid
        label={title}
        events={events}
        // Registered, past and cancelled cards offer no sign-up, so eligibility never shows.
        eligible
        now={now}
        registeredEventIds={registeredIds}
        attendedEventIds={attendedEventIds}
        withdrawnEventIds={withdrawnIds}
        pendingEventIds={pendingEventIds}
        rejectedEventIds={rejectedEventIds}
      />
    </section>
  )

  return (
    <div className="flex flex-col gap-8">
      {current.length > 0 ? (
        group("upcoming-registrations", "Upcoming events", current)
      ) : (
        <EmptyState title="No upcoming events" description="Events you sign up for show up here." action={findEvents} />
      )}
      {over.length > 0 && group("completed-registrations", "Completed events", over)}
      {dropped.length > 0 && group("cancelled-registrations", "Cancelled events", dropped)}
    </div>
  )
}
