"use client"

import { CalendarIcon, ClockIcon, EyeIcon } from "lucide-react"
import { useState } from "react"

import { LocationPill } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import type { Event } from "@/lib/adapters/types"

import { formatCompactTimeRange, formatEventDate, formatEventDateTime } from "../utils/formatStaffEvent"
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

export type EventPreviewButtonProps = {
  event: Event
  now: number
}

/**
 * Figma "View Event" on the manage page. The volunteer event page is for
 * volunteers only, so staff get the same details here, read-only: what
 * volunteers are told about the event, plus its status and sign-ups.
 */
export function EventPreviewButton({ event, now }: EventPreviewButtonProps) {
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
            <ModalBody className="flex flex-col gap-6">
              <div className="flex gap-4">
                <EventThumbnail className="hidden size-25 rounded-sm sm:flex" />
                <div className="flex min-w-0 flex-col gap-2">
                  {event.category && <p className="text-caption-md text-brand">{event.category}</p>}
                  <h3 className="text-header-lg wrap-anywhere">{event.title}</h3>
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
                  {event.registration_deadline
                    ? formatEventDateTime(event.registration_deadline)
                    : "When the event starts"}
                </Row>
              </dl>
              <LocationPill location={event.location} className="min-h-10 rounded-sm p-2 text-body-sm" />

              {event.requirements && (
                <section aria-labelledby="event-preview-requirements" className="flex flex-col gap-1">
                  <h4 id="event-preview-requirements" className="text-header-sm">
                    Requirements
                  </h4>
                  <p className="text-body-sm wrap-anywhere whitespace-pre-line">{event.requirements}</p>
                </section>
              )}
            </ModalBody>
            <ModalFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
            </ModalFooter>
          </ModalContent>
        </Dialog>
      )}
    </>
  )
}
