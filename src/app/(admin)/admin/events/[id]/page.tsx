import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Breadcrumbs } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import {
  EventOverviewCard,
  EventStatusActions,
  EventThumbnail,
  formatCompactTimeRange,
  formatEventDate,
  getEventRegistrationsAction,
  getStaffEvent,
  StaffEventStatusChip,
  transitionBlocker,
} from "@/features/events"

const TRAIL = [{ label: "Events", href: "/admin/events" }, { label: "Manage Event" }]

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
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,273px)_minmax(0,1fr)]">
      {/* Figma `1495:113659`: artwork, the name and the date. The status and its changes
          (publish, complete, cancel) carry real function the frames give no place for, so
          they sit in the room below. Location, description and the rest are in View Event. */}
      <div className="flex min-w-0 flex-col gap-4">
        <EventThumbnail className="size-25 rounded-sm" />
        <div className="flex flex-col gap-1">
          <h1 className="text-header-lg wrap-anywhere">{event.title}</h1>
          <p className="text-body-sm text-muted-foreground">{formatEventDate(event)}</p>
          <p className="text-body-sm text-muted-foreground">{formatCompactTimeRange(event)}</p>
        </div>
        <StaffEventStatusChip event={event} now={now} />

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
      </div>

      <EventOverviewCard event={event} registrations={registrations} started={started} now={now} />
    </div>
  )
}

export default function StaffEventPage({ params }: PageProps<"/admin/events/[id]">) {
  return (
    <div className="flex flex-col gap-6">
      {/* Figma draws "‹ Events / Manage Event" in the top bar. */}
      <Breadcrumbs placement="top-bar" items={TRAIL} />
      <Suspense fallback={<LoadingState label="Loading event" />}>
        {params.then(({ id }) => (
          <StaffEvent id={id} />
        ))}
      </Suspense>
    </div>
  )
}
