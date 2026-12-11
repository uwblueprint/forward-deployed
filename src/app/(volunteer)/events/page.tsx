import Link from "next/link"
import { connection } from "next/server"
import { Suspense } from "react"
import { CalendarDaysIcon, LayoutGridIcon } from "lucide-react"

import { EmptyState, ErrorState } from "@/components/common/states"
import { addMonths, monthOf } from "@/lib/calendar"
import { cn } from "@/lib/utils"
import {
  CalendarMonthNav,
  EventCalendar,
  EventFilters,
  EventList,
  EventListLoading,
  EventsTabs,
  RegisteredEvents,
  calendarEvents,
  discoverEvents,
  eventsPageHref,
  eventsPageParams,
  getMyDiscoveryProfile,
  getMyEventsAction,
  getMyVolunteerStatusAction,
  getOpportunitiesAction,
  hasEventFilters,
  isEventOver,
  monthBounds,
  parseEventFilters,
  parseEventsPageState,
  toOpportunityFilters,
  zonedDay,
  type EventFilterValues,
  type EventsPageState,
  type EventsView,
  type MyEvents,
} from "@/features/events"
import type { Event } from "@/lib/adapters"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const NO_REGISTRATIONS: MyEvents = { upcoming: [], completed: [], cancelled: [], attended: [], pending: [], rejected: [] }

/** Events where the volunteer holds a spot: the held ones, not those waiting for staff or turned down. */
function heldEventIds(mine: MyEvents): string[] {
  const waiting = new Set([...mine.pending, ...mine.rejected])
  return [...mine.upcoming, ...mine.completed].map((event) => event.id).filter((id) => !waiting.has(id))
}

function distinct(values: (string | null)[]): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value?.trim())))].sort((a, b) =>
    a.localeCompare(b)
  )
}

async function EventsBrowser({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams
  const values = parseEventFilters(params)
  const page = parseEventsPageState(params)
  // The calendar's default month and the date presets need today's date.
  await connection()
  // eslint-disable-next-line react-hooks/purity -- after connection(), so this is the request's time
  const now = Date.now()
  const today = zonedDay(now)
  const calendar = page.view === "calendar"
  const month = page.month || monthOf(today)
  // The calendar view has no Date button: its month replaces any date range.
  const shown: EventFilterValues = calendar ? { ...values, from: "", to: "" } : values
  const filtered = hasEventFilters(shown)

  const [result, unfiltered, status, mine, profile] = await Promise.all([
    getOpportunitiesAction({ ...toOpportunityFilters(shown), ...(calendar ? monthBounds(month) : {}) }),
    // Category and location choices come from every event, not just the matches.
    filtered || calendar ? getOpportunitiesAction() : null,
    getMyVolunteerStatusAction(),
    getMyEventsAction(),
    getMyDiscoveryProfile(),
  ])

  // If the status lookup fails, don't claim the volunteer is ineligible -
  // the registration itself is still refused by RLS if they are.
  const volunteerStatus = status.ok ? status.data : "approved"
  // No volunteer profile yet means no registrations, not an error.
  const registrations = mine.ok ? mine.data : NO_REGISTRATIONS
  const registeredIds = heldEventIds(registrations)
  const eligible = volunteerStatus === "approved"

  const hrefFor = (changes: Partial<EventsPageState>, filters: EventFilterValues = values) =>
    eventsPageHref({ ...page, ...changes }, filters)

  const header = <Header view={page.view} hrefs={{ grid: hrefFor({ view: "grid" }), calendar: hrefFor({ view: "calendar" }) }} />

  if (!result.ok) {
    return (
      <>
        {header}
        <Content>
          {result.error.type === "unauthenticated" ? (
            <ErrorState title="Sign in to continue" description="Sign in to browse events." />
          ) : (
            <ErrorState title="Couldn't load events" description="Something went wrong. Refresh the page to try again." />
          )}
        </Content>
      </>
    )
  }

  const listed = calendar
    ? calendarEvents(result.data, now, registeredIds)
    : discoverEvents(result.data, now, { dated: Boolean(values.from || values.to) })
  const options = discoverEvents(unfiltered?.ok ? unfiltered.data : result.data, now)

  const monthNav = calendar && (
    <CalendarMonthNav
      month={month}
      previousHref={hrefFor({ month: addMonths(month, -1) })}
      nextHref={hrefFor({ month: addMonths(month, 1) })}
      todayHref={hrefFor({ month: "" })}
    />
  )

  const discover = (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <EventFilters
          values={shown}
          categories={distinct(options.map((event) => event.category))}
          // "Places with events" offers only places with something still to join.
          locations={distinct(options.filter((event) => !isEventOver(event, now)).map((event) => event.location))}
          today={today}
          keep={eventsPageParams(page)}
          showDate={!calendar}
          // Without it the filter still works; it just suggests nothing of the volunteer's own.
          profileLocation={profile.ok ? profile.data.location : null}
          userId={profile.ok ? profile.data.userId : null}
        />
        {monthNav}
      </div>
      {calendar ? (
        <EventCalendar
          month={month}
          events={listed}
          now={now}
          eligible={eligible}
          registeredEventIds={registeredIds}
          attendedEventIds={registrations.attended}
          pendingEventIds={registrations.pending}
          rejectedEventIds={registrations.rejected}
        />
      ) : (
        <EventList
          events={listed}
          volunteerStatus={volunteerStatus}
          filtered={filtered}
          now={now}
          registeredEventIds={registeredIds}
          attendedEventIds={registrations.attended}
          pendingEventIds={registrations.pending}
          rejectedEventIds={registrations.rejected}
        />
      )}
    </>
  )

  const registered = (
    <RegisteredPanel
      mine={mine.ok ? mine.data : null}
      noProfile={!mine.ok && mine.error.type === "no-profile"}
      failed={!mine.ok && mine.error.type !== "no-profile"}
      calendar={calendar}
      month={month}
      monthNav={monthNav}
      now={now}
      discoverHref={hrefFor({ tab: "discover" })}
    />
  )

  return (
    <>
      {header}
      <Content>
        <EventsTabs
          tab={page.tab}
          discoverCount={listed.length}
          hrefs={{ discover: hrefFor({ tab: "discover" }), registered: hrefFor({ tab: "registered" }) }}
          discover={discover}
          registered={registered}
        />
      </Content>
    </>
  )
}

function RegisteredPanel({
  mine,
  noProfile,
  failed,
  calendar,
  month,
  monthNav,
  now,
  discoverHref,
}: {
  mine: MyEvents | null
  noProfile: boolean
  failed: boolean
  calendar: boolean
  month: string
  monthNav: React.ReactNode
  now: number
  discoverHref: string
}) {
  if (failed) {
    return <ErrorState title="Couldn't load your events" description="Something went wrong. Refresh the page to try again." />
  }
  if (noProfile || !mine) {
    return (
      <EmptyState
        title="No registrations yet"
        description="Finish your volunteer application to sign up for events."
        action={
          <Link href="/volunteers/onboarding" className="font-medium text-brand underline-offset-4 hover:underline">
            Finish your application
          </Link>
        }
      />
    )
  }
  if (calendar) {
    const inMonth = (event: Event) => monthOf(zonedDay(event.starts_at)) === month
    const held = [...mine.upcoming, ...mine.completed]
    return (
      <>
        <div className="flex justify-end">{monthNav}</div>
        <EventCalendar
          month={month}
          events={held.filter(inMonth)}
          now={now}
          eligible
          registeredEventIds={heldEventIds(mine)}
          attendedEventIds={mine.attended}
          pendingEventIds={mine.pending}
          rejectedEventIds={mine.rejected}
        />
      </>
    )
  }
  return (
    <RegisteredEvents
      upcoming={mine.upcoming}
      completed={mine.completed}
      cancelled={mine.cancelled}
      attendedEventIds={mine.attended}
      pendingEventIds={mine.pending}
      rejectedEventIds={mine.rejected}
      now={now}
      discoverHref={discoverHref}
    />
  )
}

/**
 * Figma "Find Events" band (newest layout): the title on the left, Grid view / Calendar view on the right.
 * It runs past the page padding to the edges of the content area, like the top bar above it.
 */
function Header({ view, hrefs }: { view?: EventsView; hrefs?: Record<EventsView, string> }) {
  return (
    <div className="-mx-4 -mt-4 bg-linear-to-b from-selected to-canvas px-4 pt-6 pb-2 md:-mx-6 md:-mt-6 md:px-6">
      <div className="mx-auto flex min-h-12 w-full max-w-6xl flex-wrap items-center justify-between gap-3">
        <h1 className="text-header-md">Find Events</h1>
        {view && hrefs && (
          // A phone gets the grid only (Figma's phone frame has no calendar).
          <nav aria-label="Event views" className="flex gap-1 rounded-sm bg-tertiary p-1 max-md:hidden">
            <ViewLink href={hrefs.grid} current={view === "grid"} icon={LayoutGridIcon}>
              Grid view
            </ViewLink>
            <ViewLink href={hrefs.calendar} current={view === "calendar"} icon={CalendarDaysIcon}>
              Calendar view
            </ViewLink>
          </nav>
        )}
      </div>
    </div>
  )
}

function Content({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">{children}</div>
}

function ViewLink({
  href,
  current,
  icon: Icon,
  children,
}: {
  href: string
  current: boolean
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={current ? "page" : undefined}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-[3px] px-3 text-button text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        current && "bg-background text-foreground shadow-slightly-elevated"
      )}
    >
      <Icon className="size-4" />
      {children}
    </Link>
  )
}

export default function EventsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="flex flex-col gap-2">
      <Suspense
        fallback={
          <>
            <Header />
            <Content>
              <EventListLoading />
            </Content>
          </>
        }
      >
        <EventsBrowser searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
