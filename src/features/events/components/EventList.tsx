import type { Event } from "@/lib/adapters/types"
import type { Enums } from "@/lib/supabase/database.types"

import { InfoIcon } from "lucide-react"

import { EmptyState } from "@/components/common/states"
import { Alert, AlertDescription } from "@/components/ui/alert"

import { EventDiscoveryCard } from "./EventDiscoveryCard"
import { ineligibleMessage } from "./registrationMessages"

interface EventListProps {
  events: Event[]
  volunteerStatus: Enums<"volunteer_status"> | null
  /** Whether any filter is applied, for the empty-state copy. */
  filtered: boolean
  now: number
}

/** The discovery grid of published events. */
export function EventList({ events, volunteerStatus, filtered, now }: EventListProps) {
  const blockedReason = ineligibleMessage(volunteerStatus)

  return (
    <div className="flex flex-col gap-4">
      {blockedReason && (
        <Alert className="border-info-border bg-info-muted text-info">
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
        // grid-cols-1 and min-w-0 let a card shrink to the screen; without them a long
        // title sets the column's width and the page scrolls sideways on a phone.
        // Two columns start at lg: at tablet width the sidebar leaves too little room
        // for two cards, and the status chip was pushed past the edge of the screen.
        <ul aria-label="Events" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {events.map((event) => (
            <li key={event.id} className="min-w-0">
              <EventDiscoveryCard event={event} eligible={!blockedReason} now={now} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
