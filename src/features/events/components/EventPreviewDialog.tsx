"use client"

import { CalendarIcon, ClockIcon, EyeIcon, FileTextIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { LocationPill } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import type { Event } from "@/lib/adapters/types"
import { formatFileSize } from "@/lib/format"
import { publicFileUrl } from "@/lib/storage"

import { getEventResourcesAction } from "../api/actions"
import type { EventDocumentSummary, EventRoleSummary } from "../api/eventResources"
import { formatCompactTimeRange, formatEventDate, formatEventDateTime } from "../utils/formatStaffEvent"
import { eventDocumentHref } from "../utils/staffEventLinks"
import { CapacityChip } from "./CapacityChip"
import { EventThumbnail } from "./EventThumbnail"
import { StaffEventStatusChip } from "./StaffEventStatusChip"

function Row({ icon: Icon, label, children }: { icon: typeof CalendarIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-info-muted text-info">
        <Icon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-caption-sm text-muted-foreground">{label}</dt>
        <dd className="text-body-sm wrap-anywhere">{children}</dd>
      </div>
    </div>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h4 id={id} className="text-header-sm">
        {title}
      </h4>
      {children}
    </section>
  )
}

/** The roles and documents the preview lists; the manage page may already have them. */
export type EventPreviewResources = {
  roles: EventRoleSummary[]
  documents: EventDocumentSummary[]
}

export type EventPreviewButtonProps = {
  event: Event
  now: number
  /** The event's roles and documents. Left out, the dialog loads them when it opens. */
  resources?: EventPreviewResources
}

type Loaded = { status: "loading" } | { status: "failed" } | { status: "ready"; resources: EventPreviewResources }

function EventPreviewContent({ event, now, resources }: EventPreviewButtonProps) {
  const [loaded, setLoaded] = useState<Loaded>(() =>
    resources ? { status: "ready", resources } : { status: "loading" }
  )

  useEffect(() => {
    if (resources) return
    let current = true
    getEventResourcesAction(event.id)
      .then((result) => {
        if (!current) return
        setLoaded(
          result.ok
            ? { status: "ready", resources: { roles: result.data.roles, documents: result.data.documents } }
            : { status: "failed" }
        )
      })
      .catch(() => current && setLoaded({ status: "failed" }))
    return () => {
      current = false
    }
  }, [event.id, resources])

  const roles = loaded.status === "ready" ? loaded.resources.roles : []
  const documents = loaded.status === "ready" ? loaded.resources.documents : []

  return (
    <ModalBody className="flex flex-col gap-6">
      <div className="flex gap-4">
        <EventThumbnail
          src={publicFileUrl("event-covers", event.cover_image_path)}
          className="hidden size-25 rounded-sm sm:flex"
        />
        <div className="flex min-w-0 flex-col gap-2">
          {event.category && <p className="text-caption-md text-brand">{event.category}</p>}
          <h3 className="text-header-lg wrap-anywhere">{event.title}</h3>
          {event.host_name && (
            <p className="text-body-sm wrap-anywhere text-muted-foreground">Hosted by {event.host_name}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <StaffEventStatusChip event={event} now={now} />
            <CapacityChip event={event} size="sm" />
          </div>
        </div>
      </div>

      {event.description && (
        <p className="text-body-sm wrap-anywhere whitespace-pre-line text-muted-foreground">{event.description}</p>
      )}

      <dl className="flex flex-col gap-4 rounded-xl border border-border bg-background p-4">
        <Row icon={CalendarIcon} label="Date">
          {formatEventDate(event)}, {formatCompactTimeRange(event)}
        </Row>
        <Row icon={ClockIcon} label="Sign-ups close">
          {event.registration_deadline ? formatEventDateTime(event.registration_deadline) : "When the event starts"}
        </Row>
      </dl>
      <LocationPill location={event.location} className="min-h-10 rounded-sm p-2 text-body-sm" />

      {event.additional_directions && (
        <Section id="event-preview-directions" title="Additional directions">
          <p className="text-body-sm wrap-anywhere whitespace-pre-line">{event.additional_directions}</p>
        </Section>
      )}

      {event.requirements && (
        <Section id="event-preview-requirements" title="Requirements">
          <p className="text-body-sm wrap-anywhere whitespace-pre-line">{event.requirements}</p>
        </Section>
      )}

      {loaded.status === "loading" && (
        <p role="status" className="text-body-sm text-muted-foreground">
          Loading roles and documents…
        </p>
      )}
      {loaded.status === "failed" && (
        <p role="status" className="text-body-sm text-muted-foreground">
          Roles and documents couldn&apos;t be loaded. Close this and try again.
        </p>
      )}

      {roles.length > 0 && (
        <Section id="event-preview-roles" title="Roles">
          <ul className="flex flex-col divide-y divide-border">
            {roles.map((role) => (
              <li key={role.id} className="flex items-center justify-between gap-3 py-2 text-body-sm">
                <span className="min-w-0 wrap-anywhere">{role.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {role.spots == null ? "No limit" : `${role.spots} ${role.spots === 1 ? "spot" : "spots"}`}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {documents.length > 0 && (
        <Section id="event-preview-documents" title="Documents">
          <ul className="flex flex-col gap-2">
            {documents.map((document) => (
              <li key={document.id}>
                <a
                  href={eventDocumentHref(event.id, document.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-lg border border-border p-2 text-body-sm outline-none hover:bg-button-secondary-hover focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <FileTextIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-col">
                    <span className="wrap-anywhere">{document.title}</span>
                    <span className="text-caption-sm text-muted-foreground">
                      {[document.extension?.toUpperCase(), document.fileSize == null ? null : formatFileSize(document.fileSize)]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </ModalBody>
  )
}

/**
 * Figma "View Event" on the manage page. The volunteer event page is for
 * volunteers only, so staff get the same details here, read-only: what
 * volunteers are told about the event (cover, host, directions, roles,
 * documents), plus its status and sign-ups.
 */
export function EventPreviewButton({ event, now, resources }: EventPreviewButtonProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <EyeIcon aria-hidden data-icon="inline-start" />
        View Event
      </Button>
      {open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(false)}>
          <ModalContent>
            <ModalHeader>
              <ModalTitle>View Event</ModalTitle>
            </ModalHeader>
            <EventPreviewContent event={event} now={now} resources={resources} />
            <ModalFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
            </ModalFooter>
          </ModalContent>
        </Dialog>
      )}
    </>
  )
}
