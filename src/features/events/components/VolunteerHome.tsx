import Link from "next/link"
import { ArrowUpRightIcon, CalendarDaysIcon, FlowerIcon, MapPinIcon, SettingsIcon, TimerIcon, UsersIcon } from "lucide-react"

import { InitialsAvatar } from "@/components/common/data-display/InitialsAvatar"
import { buttonVariants } from "@/components/ui/button"
import type { Event, VolunteerStatus } from "@/lib/adapters/types"

import { formatEventDay, formatEventTimeRange, spotsLeft } from "../utils/formatEvent"

// Events have no image yet; a neutral tile holds the Figma image slot.
function ImageTile({ className }: { className: string }) {
  return (
    <div aria-hidden className={`flex shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground ${className}`}>
      <CalendarDaysIcon className="size-8" />
    </div>
  )
}

function mapsUrl(location: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`
}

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
            <ImageTile className="hidden size-24 sm:flex" />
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
              <div className="flex min-w-0 items-center gap-2 rounded-md bg-muted py-1 pr-1 pl-2 text-caption-md text-muted-foreground">
                <MapPinIcon aria-hidden className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{event.location ?? "Location to be announced"}</span>
                {event.location && (
                  <a
                    href={mapsUrl(event.location)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open ${event.location} in maps`}
                    className={buttonVariants({ variant: "outline", size: "icon-xs", className: "relative z-10" })}
                  >
                    <ArrowUpRightIcon aria-hidden />
                  </a>
                )}
              </div>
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
        <ImageTile className="size-40" />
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

const APPLICATION_NOTICE = {
  none: {
    title: "Finish your application",
    description: "You can browse events now. Signing up opens once your application is approved.",
    action: "Start application",
  },
  pending: {
    title: "Your application is in review",
    description: "You can browse events now. Signing up opens once you're approved.",
    action: "View application",
  },
  rejected: {
    title: "Your application wasn't successful",
    description: "You can't sign up for events right now, but you can apply again.",
    action: "See details",
  },
} as const

/**
 * Tells a volunteer who can't register yet why, and where to go. Without it
 * the home page looks the same for everyone and the first hint is a refused
 * sign-up. Renders nothing for an approved volunteer. `status` is null when
 * the person has no volunteer profile yet.
 */
export function ApplicationNotice({ status }: { status: VolunteerStatus | null }) {
  if (status === "approved") return null
  const copy = APPLICATION_NOTICE[status ?? "none"]

  return (
    <section
      aria-label="Application status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-header-sm">{copy.title}</h2>
        <p className="text-body-sm text-muted-foreground">{copy.description}</p>
      </div>
      <Link href="/volunteers/onboarding" className={buttonVariants({ variant: "outline" })}>
        {copy.action}
      </Link>
    </section>
  )
}
