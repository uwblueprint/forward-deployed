import Link from "next/link"
import { FlowerIcon, SettingsIcon, TimerIcon, UsersIcon } from "lucide-react"

import { InitialsAvatar, LocationPill } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import type { Event } from "@/lib/adapters/types"

import { formatEventDay, formatEventTimeRange, spotsLeft } from "../utils/formatEvent"
import { EventThumbnail } from "./EventThumbnail"

/** Figma "Your Events": the volunteer's own signups, one row each. The title links to the event. */
export function RegisteredEventList({ events, label }: { events: Event[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-y rounded-lg border bg-card">
      {events.map((event) => (
        <li key={event.id} className="relative flex flex-col gap-3 p-4 transition-colors hover:bg-muted/60 sm:flex-row sm:items-center sm:gap-6">
          <div className="sm:w-40 sm:shrink-0">
            <p className="text-header-sm">{formatEventDay(event)}</p>
            <p className="text-body-sm text-muted-foreground">{formatEventTimeRange(event)}</p>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <EventThumbnail className="hidden sm:flex" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h3 className="truncate text-header-sm">
                <Link
                  href={`/events/${event.id}`}
                  className="outline-none after:absolute after:inset-0 focus-visible:underline"
                >
                  {event.title}
                </Link>
              </h3>
              {event.category && <p className="truncate text-body-sm text-muted-foreground">{event.category}</p>}
              <LocationPill location={event.location} />
            </div>
          </div>
        </li>
      ))}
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
}

/** Figma "Your Impact": who is signed in, and what their attended events add up to. */
export function ImpactCard({ name, email, hours, eventsCompleted }: ImpactCardProps) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card shadow-xs">
      <div className="flex items-start justify-between bg-linear-to-b from-selected to-card p-4 pb-2">
        <InitialsAvatar name={name} />
        <Link
          href="/profile"
          aria-label="Profile settings"
          className={buttonVariants({ variant: "outline", size: "icon-sm" })}
        >
          <SettingsIcon aria-hidden />
        </Link>
      </div>
      <div className="flex flex-col gap-4 p-4 pt-0">
        <div className="min-w-0">
          <p className="truncate text-header-sm">{name}</p>
          <p className="truncate text-caption-sm text-muted-foreground">{email}</p>
        </div>
        <dl className="grid grid-cols-2 gap-2">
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

/** Figma "Discover Events" card: a slim tile with the spots left. */
export function DiscoverEventCard({ event }: { event: Event }) {
  const spots = spotsLeft(event)

  return (
    <Link
      href={`/events/${event.id}`}
      className="flex w-44 shrink-0 flex-col gap-2 rounded-xl p-2 transition-colors outline-none hover:bg-primary/5 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="relative">
        <EventThumbnail className="size-40" />
        {spots != null && (
          <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-selected px-1.5 py-0.5 text-caption-sm text-brand">
            <UsersIcon aria-hidden className="size-3" />
            {spots} {spots === 1 ? "Spot" : "Spots"}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="truncate text-header-sm">{event.title}</h3>
        <p className="truncate text-body-sm text-muted-foreground">{formatEventDay(event)}</p>
      </div>
    </Link>
  )
}
