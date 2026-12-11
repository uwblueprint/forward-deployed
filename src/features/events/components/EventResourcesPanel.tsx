import Link from "next/link"
import { ChevronLeftIcon, ChevronRightIcon, RepeatIcon } from "lucide-react"

import { DocumentLink, StatusChip } from "@/components/common/data-display"
import { ErrorMessage } from "@/components/common/forms"
import type { Event } from "@/lib/adapters/types"
import { formatFileSize } from "@/lib/format"

import type { EventResources, EventRoleSummary, EventSeriesSummary, SeriesFrequency } from "../api/eventResources"
import { formatEventDay } from "../utils/formatEvent"
import { formatLongDate } from "../utils/formatStaffEvent"
import { eventDocumentHref, eventWaiverHref, staffEventHref } from "../utils/staffEventLinks"
import { isRoleFull, roleFill } from "../utils/roleFill"

const FREQUENCY: Record<SeriesFrequency, string> = {
  daily: "Repeats daily",
  weekly: "Repeats weekly",
  biweekly: "Repeats every 2 weeks",
  monthly: "Repeats monthly",
}

/** "Repeats weekly until Jan 24, 2027" or "Repeats weekly, 8 times". */
export function seriesPattern(series: Pick<EventSeriesSummary, "frequency" | "untilDate" | "occurrenceCount">): string {
  const pattern = FREQUENCY[series.frequency]
  // until_date is a calendar date; read it at noon UTC so no time zone moves it a day.
  if (series.untilDate) return `${pattern} until ${formatLongDate(`${series.untilDate}T12:00:00Z`).replace(/^\w+, /, "")}`
  if (series.occurrenceCount) return `${pattern}, ${series.occurrenceCount} times`
  return pattern
}

/**
 * The event's place in a recurring series (create form "Repeats"): the
 * pattern, which date this is, and links to the dates either side.
 */
export function EventSeriesLinks({ series }: { series: EventSeriesSummary }) {
  return (
    <section aria-label="Series" className="flex flex-col gap-2">
      <p className="flex items-center gap-1.5 text-body-sm">
        <RepeatIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <span>
          {seriesPattern(series)}
          <span className="text-muted-foreground">
            {" "}
            · {series.position} of {series.total}
          </span>
        </span>
      </p>
      {(series.previous || series.next) && (
        <nav aria-label="Other dates in this series" className="flex flex-wrap gap-x-4 gap-y-1 text-body-sm">
          {series.previous && (
            <Link
              href={staffEventHref(series.previous.id)}
              aria-label={`Previous date, ${formatEventDay(series.previous)}`}
              className="inline-flex items-center gap-1 rounded-sm text-info underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <ChevronLeftIcon aria-hidden className="size-4" />
              {formatEventDay(series.previous)}
            </Link>
          )}
          {series.next && (
            <Link
              href={staffEventHref(series.next.id)}
              aria-label={`Next date, ${formatEventDay(series.next)}`}
              className="inline-flex items-center gap-1 rounded-sm text-info underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {formatEventDay(series.next)}
              <ChevronRightIcon aria-hidden className="size-4" />
            </Link>
          )}
        </nav>
      )}
    </section>
  )
}

function RolesSection({ roles }: { roles: EventRoleSummary[] }) {
  return (
    <section aria-labelledby="event-roles" className="flex flex-col gap-2">
      <h2 id="event-roles" className="text-header-sm">
        Roles
      </h2>
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background">
        {roles.map((role) => (
          <li key={role.id} className="flex items-center justify-between gap-3 px-3 py-2 text-body-sm">
            <span className="min-w-0 wrap-anywhere">{role.name}</span>
            {isRoleFull(role) ? (
              <StatusChip tone="success">{`Full, ${roleFill(role)}`}</StatusChip>
            ) : (
              <span className="shrink-0 text-muted-foreground tabular-nums">{roleFill(role)}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

type EventResourcesPanelProps = {
  event: Pick<Event, "id" | "waiver_path" | "additional_directions">
  /** Null when they couldn't be loaded: the panel says so instead of looking empty. */
  resources: EventResources | null
}

/**
 * The manage page's left column under the event's name: how full each role
 * is, the waiver and documents attached to the event, and extra directions.
 * Files open through staff links that check access and hand out a fresh
 * short-lived link each time.
 */
export function EventResourcesPanel({ event, resources }: EventResourcesPanelProps) {
  const documents = resources?.documents ?? []
  const hasFiles = Boolean(event.waiver_path) || documents.length > 0

  return (
    <>
      {!resources && (
        <ErrorMessage message="Couldn't load this event's roles and documents. Refresh the page to try again." />
      )}

      {resources && resources.roles.length > 0 && <RolesSection roles={resources.roles} />}

      {hasFiles && (
        <section aria-labelledby="event-documents" className="flex flex-col gap-2">
          <h2 id="event-documents" className="text-header-sm">
            Documents
          </h2>
          <div className="flex flex-col gap-2">
            {event.waiver_path && (
              <DocumentLink href={eventWaiverHref(event.id)} name="Waiver" detail="PDF · volunteers sign this" className="max-w-full" />
            )}
            {documents.map((document) => (
              <DocumentLink
                key={document.id}
                href={eventDocumentHref(event.id, document.id)}
                name={document.title}
                detail={[document.extension?.toUpperCase(), document.fileSize ? formatFileSize(document.fileSize) : null]
                  .filter(Boolean)
                  .join(" · ") || undefined}
                className="max-w-full"
              />
            ))}
          </div>
        </section>
      )}

      {event.additional_directions && (
        <section aria-labelledby="event-directions" className="flex flex-col gap-1">
          <h2 id="event-directions" className="text-header-sm">
            Directions
          </h2>
          <p className="text-body-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
            {event.additional_directions}
          </p>
        </section>
      )}
    </>
  )
}
