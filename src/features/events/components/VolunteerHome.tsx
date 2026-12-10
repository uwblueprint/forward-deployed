import Link from "next/link"
import { FlowerIcon, SettingsIcon, TimerIcon } from "lucide-react"

import { InitialsAvatar, LocationPill } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import type { Event } from "@/lib/adapters/types"

import { formatEventDay } from "../utils/formatEvent"
import { formatCompactTimeRange } from "../utils/formatStaffEvent"
import { eventCoverUrl } from "../utils/volunteerEvents"
import { EventStatusChip, eventChip } from "./EventStatusChip"
import { EventThumbnail } from "./EventThumbnail"

// Figma's home rows write the day without a comma: "Saturday Oct 31".
function rowDay(event: Pick<Event, "starts_at">) {
  return formatEventDay(event).replace(",", "")
}

interface RegisteredEventListProps {
  events: Event[]
  label: string
  /** Events whose sign-up waits for staff: their row says "In review" or "On waitlist". */
  pendingEventIds?: readonly string[]
  /** Events staff turned the sign-up down for: their row says "Not accepted". */
  rejectedEventIds?: readonly string[]
  /** The clock the chips are read against (server render time). */
  now?: number
}

/**
 * Figma "upcoming-event-card": the volunteer's own signups, one row each, with
 * the cover, the title, the host and the place. The title links to the event
 * and the link covers the row. Desktop puts the date and time in a column on
 * the left; a phone puts them on one line above the image, and the rows run
 * edge to edge. A sign-up still waiting for staff, or turned down, carries its
 * chip (the held spots need none: the list is of them).
 */
export function RegisteredEventList({
  events,
  label,
  pendingEventIds = [],
  rejectedEventIds = [],
  now = 0,
}: RegisteredEventListProps) {
  return (
    <ul aria-label={label} className="-mx-4 divide-y divide-border border-y bg-card sm:mx-0 sm:rounded-xl sm:border">
      {events.map((event) => {
        const pending = pendingEventIds.includes(event.id)
        const rejected = rejectedEventIds.includes(event.id)
        const chip = pending || rejected ? eventChip(event, now, { eligible: true, pending, rejected }) : null
        return (
          <li
            key={event.id}
            className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 transition-colors hover:bg-accent has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50 sm:grid-cols-[minmax(0,13rem)_auto_minmax(0,1fr)]"
          >
            <p className="col-span-2 flex flex-wrap gap-x-2 sm:col-span-1 sm:flex-col">
              <span className="text-header-sm max-sm:text-body-sm max-sm:font-medium">{rowDay(event)}</span>
              <span className="text-body-sm text-muted-foreground sm:text-body-md">{formatCompactTimeRange(event)}</span>
            </p>
            <EventThumbnail src={eventCoverUrl(event)} className="row-start-2 sm:col-start-2 sm:row-start-1" />
            <div className="col-start-2 row-start-2 flex min-w-0 flex-col gap-2 sm:col-start-3 sm:row-start-1">
              <div className="flex min-w-0 flex-col">
                <h3 className="truncate text-header-sm">
                  <Link href={`/events/${event.id}`} className="outline-none after:absolute after:inset-0">
                    {event.title}
                  </Link>
                </h3>
                {event.host_name && <p className="truncate text-body-md text-muted-foreground">{event.host_name}</p>}
              </div>
              <LocationPill location={event.location} />
              {chip && <EventStatusChip chip={chip} className="self-start" />}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** Hours as "2", "2.5": one decimal at most. */
function formatHours(hours: number) {
  return String(Math.round(hours * 10) / 10)
}

interface ImpactCardProps {
  name: string
  email: string
  hours: number
  eventsCompleted: number
  /** Their avatar's public URL; initials show without one. */
  avatarSrc?: string | null
  /** The one-line bio they wrote in Settings. */
  bio?: string | null
}

/** Figma "Your Impact": who is signed in, and what their attended events add up to. */
export function ImpactCard({ name, email, hours, eventsCompleted, avatarSrc = null, bio = null }: ImpactCardProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-start justify-between bg-linear-to-b from-selected to-card p-4 pb-2">
        <InitialsAvatar name={name} src={avatarSrc} />
        <Link href="/profile" aria-label="Settings" className={buttonVariants({ variant: "outline", size: "icon" })}>
          <SettingsIcon aria-hidden />
        </Link>
      </div>
      <div className="flex flex-col gap-4 p-4 pt-0">
        <div className="min-w-0">
          <p className="truncate text-header-sm">{name}</p>
          <p className="truncate text-caption-sm text-muted-foreground">{email}</p>
          {bio && <p className="mt-2 text-body-sm break-words">{bio}</p>}
        </div>
        <dl className="flex flex-col gap-2">
          <div className="flex flex-col gap-1 rounded-lg bg-muted p-3">
            <dt className="flex items-center justify-between gap-2 text-caption-md text-muted-foreground">
              Volunteer hours <TimerIcon aria-hidden className="size-4" />
            </dt>
            <dd className="text-header-md">{formatHours(hours)}</dd>
          </div>
          <div className="flex flex-col gap-1 rounded-lg bg-muted p-3">
            <dt className="flex items-center justify-between gap-2 text-caption-md text-muted-foreground">
              Events completed <FlowerIcon aria-hidden className="size-4" />
            </dt>
            <dd className="text-header-md">{eventsCompleted}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

/**
 * Figma "event-card-slim": the cover with the spots chip over its lower right,
 * a two-line title, then the host (the day when the event names no host).
 * 176px wide, 136px on a phone.
 */
export function DiscoverEventCard({ event, now }: { event: Event; now: number }) {
  const chip = eventChip(event, now, { eligible: true })

  return (
    <div className="relative flex w-34 shrink-0 flex-col gap-2 rounded-xl p-2 transition-colors hover:bg-selected has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50 sm:w-44">
      <div className="relative">
        <EventThumbnail src={eventCoverUrl(event)} className="size-30 sm:size-40" />
        {chip.kind === "spots" && <EventStatusChip chip={chip} className="absolute right-2 bottom-2" />}
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-body-lg">
          <Link href={`/events/${event.id}`} className="outline-none after:absolute after:inset-0">
            {event.title}
          </Link>
        </h3>
        <p className="truncate text-body-sm text-muted-foreground">{event.host_name || formatEventDay(event)}</p>
      </div>
    </div>
  )
}
