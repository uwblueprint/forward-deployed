import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Breadcrumbs, DetailList, DetailRow } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import {
  EventOverviewCard,
  EventStatusActions,
  EventThumbnail,
  formatEventTimeRange,
  getEventRegistrationsAction,
  getStaffEvent,
  StaffEventStatusChip,
  transitionBlocker,
} from "@/features/events"
import type { Event } from "@/lib/adapters/types"
import { formatDate } from "@/lib/format"

/** "Nov 21, 2026", or both days for an event that runs past midnight or longer. */
function days(event: Event): string {
  const start = formatDate(event.starts_at)
  const end = formatDate(event.ends_at)
  return start === end ? start : `${start} to ${end}`
}

async function StaffEvent({ id }: { id: string }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const [eventResult, registrationsResult] = await Promise.all([getStaffEvent(id), getEventRegistrationsAction(id)])
  if (!eventResult.ok) {
    // requireRole already handled signed-out and non-staff callers.
    if (eventResult.error.type !== "backend") notFound()
    console.error("Failed to load event", eventResult.error)
    return <ErrorState title="Couldn't load this event" description="Refresh the page to try again." />
  }
  const event = eventResult.data
  // Server Component: renders once per request, after the request-bound queries above.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  const started = new Date(event.starts_at).getTime() <= now
  // The one blocked change worth explaining: a draft with no way forward looks broken otherwise.
  const publishBlocker = event.status === "draft" ? transitionBlocker(event, "published", now) : null

  const registrations = registrationsResult.ok ? registrationsResult.data : null
  if (!registrationsResult.ok) console.error("Failed to load sign-ups", registrationsResult.error)

  return (
    <div className="flex flex-col gap-6">
      <Breadcrumbs items={[{ label: "Events", href: "/admin/events" }, { label: "Manage Event" }]} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <EventThumbnail />
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-header-md wrap-anywhere">{event.title}</h1>
              <StaffEventStatusChip event={event} now={now} />
            </div>
            <p className="text-body-sm text-muted-foreground">{days(event)}</p>
            <p className="text-body-sm text-muted-foreground">{formatEventTimeRange(event)}</p>
          </div>

          {publishBlocker && (
            <p className="text-body-sm text-muted-foreground">{publishBlocker}. Edit the start time to publish it.</p>
          )}
          {event.status === "published" && new Date(event.ends_at).getTime() <= now && (
            <p className="text-body-sm text-muted-foreground">
              This event has ended. Record attendance, then mark it completed.
            </p>
          )}

          <div className="flex flex-col gap-2 *:w-full">
            <EventStatusActions event={event} now={now} />
          </div>

          <DetailList>
            <DetailRow label="Location">{event.location}</DetailRow>
            <DetailRow label="Category">{event.category}</DetailRow>
            <DetailRow label="Capacity">{event.capacity == null ? "No limit" : String(event.capacity)}</DetailRow>
            <DetailRow label="Sign-up deadline">
              {event.registration_deadline ? formatDate(event.registration_deadline) : "When the event starts"}
            </DetailRow>
            <DetailRow label="Description">{event.description}</DetailRow>
            <DetailRow label="Requirements">{event.requirements}</DetailRow>
          </DetailList>
        </div>

        <EventOverviewCard event={event} registrations={registrations} started={started} />
      </div>
    </div>
  )
}

export default function StaffEventPage({ params }: PageProps<"/admin/events/[id]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading event" />}>
      {params.then(({ id }) => (
        <StaffEvent id={id} />
      ))}
    </Suspense>
  )
}
