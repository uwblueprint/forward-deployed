import type { Event } from "@/lib/adapters/types"
import type { Enums } from "@/lib/supabase/database.types"

import { InfoIcon } from "lucide-react"

import { EmptyState } from "@/components/common/states"
import { Alert, AlertDescription } from "@/components/ui/alert"

import { EventDiscoveryCard } from "./EventDiscoveryCard"
import { ineligibleMessage } from "./registrationMessages"

interface EventCardGridProps {
  events: Event[]
  label: string
  eligible: boolean
  now: number
  registeredEventIds?: readonly string[]
  attendedEventIds?: readonly string[]
  withdrawnEventIds?: readonly string[]
  /** Sign-ups waiting for staff (in review, or on the waitlist). */
  pendingEventIds?: readonly string[]
  /** Sign-ups staff turned down. */
  rejectedEventIds?: readonly string[]
}

/**
 * Event cards two to a row from lg (Figma "Find Events" grid). On a phone the
 * cards run edge to edge with dividers between them (Figma iPhone "Find Events").
 */
export function EventCardGrid({
  events,
  label,
  eligible,
  now,
  registeredEventIds = [],
  attendedEventIds = [],
  withdrawnEventIds = [],
  pendingEventIds = [],
  rejectedEventIds = [],
}: EventCardGridProps) {
  return (
    // grid-cols-1 and min-w-0 let a card shrink to the screen; without them a long
    // title sets the column's width and the page scrolls sideways on a phone.
    <ul
      aria-label={label}
      className="-mx-4 grid grid-cols-1 divide-y divide-border border-y sm:mx-0 sm:gap-4 sm:divide-y-0 sm:border-y-0 lg:grid-cols-2"
    >
      {events.map((event) => (
        <li key={event.id} className="min-w-0">
          <EventDiscoveryCard
            event={event}
            eligible={eligible}
            now={now}
            registered={registeredEventIds.includes(event.id)}
            attended={attendedEventIds.includes(event.id)}
            withdrawn={withdrawnEventIds.includes(event.id)}
            pending={pendingEventIds.includes(event.id)}
            rejected={rejectedEventIds.includes(event.id)}
          />
        </li>
      ))}
    </ul>
  )
}

interface EventListProps {
  events: Event[]
  volunteerStatus: Enums<"volunteer_status"> | null
  /** Whether any filter is applied, for the empty-state copy. */
  filtered: boolean
  now: number
  /** Events the volunteer holds a spot at, so their cards say "Registered". */
  registeredEventIds?: readonly string[]
  attendedEventIds?: readonly string[]
  /** Events they asked to join and wait on ("In review", "On waitlist"). */
  pendingEventIds?: readonly string[]
  /** Events staff turned their sign-up down for ("Not accepted"). */
  rejectedEventIds?: readonly string[]
}

/** The Discover grid: events open to sign up for, then recently completed ones (greyed). */
export function EventList({
  events,
  volunteerStatus,
  filtered,
  now,
  registeredEventIds,
  attendedEventIds,
  pendingEventIds,
  rejectedEventIds,
}: EventListProps) {
  const blockedReason = ineligibleMessage(volunteerStatus)

  return (
    <div className="flex flex-col gap-4">
      {blockedReason && (
        <Alert variant="info">
          <InfoIcon aria-hidden />
          <AlertDescription className="text-current">{blockedReason}</AlertDescription>
        </Alert>
      )}
      {events.length === 0 ? (
        <EmptyState
          title="No events found"
          description={filtered ? "Try a different search or clear your filters." : "Check back soon for new events."}
        />
      ) : (
        <EventCardGrid
          label="Events"
          events={events}
          eligible={!blockedReason}
          now={now}
          registeredEventIds={registeredEventIds}
          attendedEventIds={attendedEventIds}
          pendingEventIds={pendingEventIds}
          rejectedEventIds={rejectedEventIds}
        />
      )}
    </div>
  )
}
