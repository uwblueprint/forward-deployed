import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { DetailList, DetailRow, DetailSection, DetailSections, PageHeader } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { requireRole } from "@/features/auth"
import {
  EventSignups,
  EventStatusActions,
  formatEventTimeRange,
  getEventRegistrationsAction,
  getStaffEvent,
  StaffEventStatusChip,
  transitionBlocker,
  type EventRegistration,
} from "@/features/events"
import type { Event } from "@/lib/adapters/types"
import { formatDate } from "@/lib/format"

function when(event: Event): string {
  const start = formatDate(event.starts_at)
  const end = formatDate(event.ends_at)
  // A multi-day event names both days; the time range alone would read as one evening.
  return start === end ? `${start}, ${formatEventTimeRange(event)}` : `${start} to ${end}, ${formatEventTimeRange(event)}`
}

function signupSummary(registrations: EventRegistration[], capacity: number | null): string {
  const registered = registrations.filter((r) => r.status === "registered")
  const cancelled = registrations.length - registered.length
  const attended = registered.filter((r) => r.attendance_status === "attended").length
  const parts = [capacity == null ? `${registered.length} registered` : `${registered.length} of ${capacity} spots taken`]
  if (cancelled > 0) parts.push(`${cancelled} cancelled`)
  if (attended > 0) parts.push(`${attended} attended`)
  return parts.join(" · ")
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: "Events", href: "/admin/events" }, { label: "Manage Event" }]}
        title={event.title}
        badge={<StaffEventStatusChip event={event} now={now} />}
        actions={
          <>
            {event.status !== "cancelled" && (
              <Link href={`/admin/events/${event.id}/edit`} className={buttonVariants({ variant: "outline" })}>
                Edit Event
              </Link>
            )}
            <EventStatusActions event={event} now={now} />
          </>
        }
      />

      {publishBlocker && (
        <p className="text-body-sm text-muted-foreground">{publishBlocker}. Edit the start time to publish it.</p>
      )}
      {event.status === "published" && new Date(event.ends_at).getTime() <= now && (
        <p className="text-body-sm text-muted-foreground">
          This event has ended. Record attendance below, then mark it completed.
        </p>
      )}

      <DetailSections>
        <DetailSection title="Event overview">
          <DetailList>
            <DetailRow label="When">{when(event)}</DetailRow>
            <DetailRow label="Location">{event.location}</DetailRow>
            <DetailRow label="Category">{event.category}</DetailRow>
            <DetailRow label="Capacity">{event.capacity == null ? "No limit" : String(event.capacity)}</DetailRow>
            <DetailRow label="Sign-up deadline">
              {event.registration_deadline ? formatDate(event.registration_deadline) : "When the event starts"}
            </DetailRow>
            <DetailRow label="Description">{event.description}</DetailRow>
            <DetailRow label="Requirements">{event.requirements}</DetailRow>
          </DetailList>
        </DetailSection>

        {registrationsResult.ok ? (
          <DetailSection
            title="Sign-ups"
            description={
              registrationsResult.data.length === 0
                ? event.status === "draft"
                  ? "Volunteers can sign up once the event is published."
                  : "No one has signed up yet."
                : `${signupSummary(registrationsResult.data, event.capacity)}${started ? "" : ". Attendance can be recorded once the event starts."}`
            }
          >
            {registrationsResult.data.length > 0 && (
              <EventSignups registrations={registrationsResult.data} started={started} />
            )}
          </DetailSection>
        ) : (
          <DetailSection title="Sign-ups">
            <ErrorState title="Couldn't load sign-ups" description="Refresh the page to try again." />
          </DetailSection>
        )}
      </DetailSections>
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
