import Link from "next/link"
import {
  BanIcon,
  CircleCheckIcon,
  CircleSlash2Icon,
  CircleXIcon,
  ClockIcon,
  InfoIcon,
  UsersIcon,
  WindIcon,
  type LucideIcon,
} from "lucide-react"

import type { Event } from "@/lib/adapters/types"
import { cn } from "@/lib/utils"

import { formatTileTime } from "../utils/calendar"
import { type EventChipKind, eventChip } from "./EventStatusChip"

// Figma "_Calendar_event": a round status icon per type. Registered = green check-circle,
// Full = amber slashed circle, Not eligible = red x-circle, Open = blue users,
// Complete = grey wind. In review and On waitlist take the chip's blue info icon;
// Not accepted, Closed, Unavailable and Cancelled are ours.
const TILE_STATUS: Record<EventChipKind, { icon: LucideIcon; className: string }> = {
  spots: { icon: UsersIcon, className: "bg-selected text-brand" },
  open: { icon: UsersIcon, className: "bg-selected text-brand" },
  registered: { icon: CircleCheckIcon, className: "bg-success-muted text-success" },
  "in-review": { icon: InfoIcon, className: "bg-info-muted text-info" },
  waitlist: { icon: InfoIcon, className: "bg-info-muted text-info" },
  "not-accepted": { icon: CircleXIcon, className: "bg-destructive-muted text-danger" },
  attended: { icon: CircleCheckIcon, className: "bg-success text-primary-foreground" },
  full: { icon: CircleSlash2Icon, className: "bg-warning-muted text-warning" },
  "not-eligible": { icon: CircleXIcon, className: "bg-destructive-muted text-danger" },
  completed: { icon: WindIcon, className: "bg-secondary text-muted-foreground" },
  closed: { icon: ClockIcon, className: "bg-secondary text-muted-foreground" },
  unavailable: { icon: BanIcon, className: "bg-secondary text-muted-foreground" },
  cancelled: { icon: BanIcon, className: "bg-secondary text-muted-foreground" },
}

export interface CalendarTileOptions {
  now: number
  eligible: boolean
  registeredEventIds: readonly string[]
  attendedEventIds: readonly string[]
  /** Sign-ups waiting for staff (in review, or on the waitlist). */
  pendingEventIds?: readonly string[]
  /** Sign-ups staff turned down. */
  rejectedEventIds?: readonly string[]
}

/**
 * One event in a calendar day: title, start time and a status icon. Hover or
 * keyboard focus swaps the icon for the labelled chip ("34 spots"); the label is
 * always in the link's name. Days before today are greyed (`past`).
 */
export function CalendarEventTile({
  event,
  past,
  options,
}: {
  event: Event
  past: boolean
  options: CalendarTileOptions
}) {
  const chip = eventChip(event, options.now, {
    eligible: options.eligible,
    registered: options.registeredEventIds.includes(event.id),
    attended: options.attendedEventIds.includes(event.id),
    pending: options.pendingEventIds?.includes(event.id),
    rejected: options.rejectedEventIds?.includes(event.id),
  })
  const status = TILE_STATUS[chip.kind]
  const Icon = status.icon

  return (
    <Link
      href={`/events/${event.id}`}
      className={cn(
        "group/tile flex min-w-0 flex-col rounded-lg border border-border bg-background px-2 py-1 text-caption-md transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
        past && "border-transparent bg-tertiary text-tertiary-foreground hover:bg-tertiary"
      )}
    >
      <span className={cn("truncate font-medium text-foreground", past && "text-tertiary-foreground")}>
        {event.title}
      </span>
      <span className="flex min-w-0 items-center justify-between gap-1">
        <span className={cn("shrink-0 text-muted-foreground", past && "text-tertiary-foreground")}>
          {formatTileTime(event)}
        </span>
        <span
          className={cn(
            "inline-flex h-5 min-w-0 items-center gap-1.5 rounded-full px-1 group-hover/tile:px-2 group-focus-visible/tile:px-2",
            status.className,
            past && "bg-transparent text-tertiary-foreground"
          )}
        >
          <Icon aria-hidden className="size-3 shrink-0" />
          <span className="sr-only truncate group-hover/tile:not-sr-only group-focus-visible/tile:not-sr-only">
            {chip.label}
          </span>
        </span>
      </span>
    </Link>
  )
}
