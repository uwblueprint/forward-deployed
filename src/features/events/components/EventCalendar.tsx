import Link from "next/link"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import type { Event } from "@/lib/adapters/types"
import { formatMonth, monthOf, monthWeeks } from "@/lib/calendar"
import { cn } from "@/lib/utils"

import { eventsByDay, zonedDay } from "../utils/calendar"
import { CalendarDayMore } from "./CalendarDayMore"
import { CalendarEventTile } from "./CalendarEventTile"

const WEEKDAYS = [
  ["Sun", "Sunday"],
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
] as const

// A cell has room for two tiles. With more events, the second slot becomes "N more"
// (Figma: Nov 14 shows one tile and "2 more").
const SLOTS = 2

interface EventCalendarProps {
  /** "YYYY-MM" */
  month: string
  /** Events starting in the month; events of the neighbouring months' days are not shown. */
  events: Event[]
  now: number
  eligible: boolean
  registeredEventIds?: readonly string[]
  attendedEventIds?: readonly string[]
  pendingEventIds?: readonly string[]
  rejectedEventIds?: readonly string[]
}

/**
 * Figma "Calendar view": a Sunday-first month grid. Days before today are greyed,
 * today's date sits in a filled square, and each event is a tile that opens the
 * event like a card does.
 */
export function EventCalendar({
  month,
  events,
  now,
  eligible,
  registeredEventIds = [],
  attendedEventIds = [],
  pendingEventIds = [],
  rejectedEventIds = [],
}: EventCalendarProps) {
  const today = zonedDay(now)
  const days = eventsByDay(events)
  const options = { now, eligible, registeredEventIds, attendedEventIds, pendingEventIds, rejectedEventIds }

  return (
    // Seven columns need room; a phone scrolls the grid sideways rather than crushing it.
    // Relative, so the tiles' screen-reader-only text stays in this scroller and doesn't widen the page.
    <div className="relative -mx-4 overflow-x-auto sm:mx-0">
      <div className="min-w-3xl overflow-hidden border-y border-border bg-background sm:rounded-xl sm:border">
        <table className="w-full table-fixed border-collapse [&_tr:last-child>td]:border-b-0 [&_tr>*:last-child]:border-r-0">
          <caption className="sr-only">Events in {formatMonth(month)}</caption>
          <thead>
            <tr>
              {WEEKDAYS.map(([short, long]) => (
                <th key={short} scope="col" aria-label={long} className="h-10 border-r border-b border-border text-body-sm font-normal">
                  {short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthWeeks(month).map((week) => (
              <tr key={week[0]}>
                {week.map((day) => {
                  const inMonth = monthOf(day) === month
                  const past = day < today
                  const dayEvents = inMonth ? (days.get(day) ?? []) : []
                  const overflow = dayEvents.length > SLOTS
                  const shown = overflow ? dayEvents.slice(0, SLOTS - 1) : dayEvents
                  return (
                    <td
                      key={day}
                      className={cn(
                        "h-36 border-r border-b border-border p-1.5 align-top",
                        past && "bg-muted",
                        !inMonth && "bg-background"
                      )}
                    >
                      <div className="flex flex-col gap-1">
                        <time
                          dateTime={day}
                          className={cn(
                            "w-fit min-w-5 rounded-lg px-1 text-center text-caption-md text-muted-foreground",
                            day === today && "bg-primary text-primary-foreground",
                            !inMonth && "text-tertiary-foreground"
                          )}
                        >
                          {Number(day.slice(8))}
                          {day === today && <span className="sr-only"> (today)</span>}
                        </time>
                        {shown.length > 0 && (
                          <ul className="flex flex-col gap-1">
                            {shown.map((event) => (
                              <li key={event.id}>
                                <CalendarEventTile event={event} past={past} options={options} />
                              </li>
                            ))}
                          </ul>
                        )}
                        {overflow && (
                          <CalendarDayMore
                            day={day}
                            events={dayEvents}
                            hidden={dayEvents.length - shown.length}
                            past={past}
                            options={options}
                          />
                        )}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Figma calendar toolbar, right side: "November 2026", previous / next month, "Today". */
export function CalendarMonthNav({
  month,
  previousHref,
  nextHref,
  todayHref,
}: {
  month: string
  previousHref: string
  nextHref: string
  todayHref: string
}) {
  const iconLink = buttonVariants({ variant: "ghost", size: "icon" })
  return (
    <div className="flex items-center gap-2">
      <p aria-live="polite" className="mr-2 text-header-md">
        {formatMonth(month)}
      </p>
      <Link href={previousHref} scroll={false} aria-label="Previous month" className={iconLink}>
        <ChevronLeftIcon aria-hidden />
      </Link>
      <Link href={nextHref} scroll={false} aria-label="Next month" className={iconLink}>
        <ChevronRightIcon aria-hidden />
      </Link>
      <Link href={todayHref} scroll={false} className={buttonVariants({ variant: "outline", size: "lg" })}>
        Today
      </Link>
    </div>
  )
}
