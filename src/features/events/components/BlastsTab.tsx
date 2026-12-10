"use client"

import { AlertTriangleIcon, CheckIcon, ClockIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { StatusChip, type StatusTone } from "@/components/common/data-display"
import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import type { Event } from "@/lib/adapters/types"
import { fullName } from "@/lib/format"

import type { EventBlast } from "../api/eventBlasts"
import { blastAudienceLabel } from "../utils/blastAudience"
import { formatEventDateTime } from "../utils/formatStaffEvent"
import { reviewQueueLabel, type ReviewQueueLabel } from "../utils/reviewQueue"

const DELIVERY: Record<string, { label: string; tone: StatusTone; icon: typeof CheckIcon; detail: string }> = {
  sent: { label: "Sent", tone: "success", icon: CheckIcon, detail: "Emailed to everyone in the audience." },
  not_configured: {
    label: "Not emailed",
    tone: "warning",
    icon: AlertTriangleIcon,
    detail: "Saved, not emailed: email isn't set up for this app yet.",
  },
  failed: { label: "Failed", tone: "danger", icon: XIcon, detail: "The email provider didn't accept it." },
  queued: { label: "Queued", tone: "neutral", icon: ClockIcon, detail: "Saved; sending didn't finish." },
}

function delivery(blast: Pick<EventBlast, "delivery_status">) {
  return DELIVERY[blast.delivery_status] ?? DELIVERY.queued
}

/** "Sent", "Not emailed", "Failed" or "Queued", in words and colour. */
export function BlastStatusChip({ blast }: { blast: Pick<EventBlast, "delivery_status"> }) {
  const { label, tone, icon } = delivery(blast)
  return (
    <StatusChip tone={tone} icon={icon}>
      {label}
    </StatusChip>
  )
}

const senderOf = (blast: EventBlast) => fullName(blast.sender) || "A removed account"

function recipientsText(blast: EventBlast): string {
  const count = blast.recipient_count
  if (count == null) return "Recipients not counted"
  return `${count} ${count === 1 ? "recipient" : "recipients"}`
}

function BlastDetailsDialog({ blast, queue, onClose }: { blast: EventBlast; queue: ReviewQueueLabel; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-139">
        <ModalHeader>
          <ModalTitle>Blast details</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-5">
          {/* Figma `1598:14499`: Subject and Message as two rows of one card. */}
          <dl className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background">
            <div className="flex flex-col gap-1 p-4">
              <dt className="text-body-sm font-medium">Subject</dt>
              <dd className="text-body-sm wrap-anywhere">{blast.subject}</dd>
            </div>
            <div className="flex flex-col gap-1 p-4">
              <dt className="text-body-sm font-medium">Message</dt>
              <dd className="text-body-sm wrap-anywhere whitespace-pre-wrap">{blast.body}</dd>
            </div>
          </dl>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-body-sm">
            <dt className="text-muted-foreground">Audience</dt>
            <dd>{blastAudienceLabel(blast.audience, queue)}</dd>
            <dt className="text-muted-foreground">Recipients</dt>
            <dd>{recipientsText(blast)}</dd>
            <dt className="text-muted-foreground">Sent by</dt>
            <dd className="wrap-anywhere">{senderOf(blast)}</dd>
            <dt className="text-muted-foreground">Date</dt>
            <dd>{formatEventDateTime(blast.sent_at ?? blast.created_at)}</dd>
            <dt className="text-muted-foreground">Status</dt>
            <dd className="flex flex-col items-start gap-1">
              <BlastStatusChip blast={blast} />
              <span className="text-muted-foreground">{blast.error ?? delivery(blast).detail}</span>
            </dd>
          </dl>
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}

export type BlastsTabProps = {
  event: Pick<Event, "requires_approval">
  /** Null when the history couldn't be loaded. */
  blasts: EventBlast[] | null
  /** The Send Blast button. */
  sendButton: React.ReactNode
}

/**
 * The Blasts tab of the manage page (Figma `1588:5061`, with the empty state
 * and details dialog of section `1598:13731`): every blast sent for the
 * event, newest first, with who it went to, who sent it, when, and whether it
 * was actually emailed.
 */
export function BlastsTab({ event, blasts, sendButton }: BlastsTabProps) {
  const [details, setDetails] = useState<EventBlast | null>(null)
  const queue = reviewQueueLabel(event)

  const columns = useMemo<DataTableColumnDef<EventBlast>[]>(
    () => [
      {
        id: "subject",
        header: "Subject",
        accessorFn: (blast) => `${blast.subject} ${blast.body}`,
        cell: ({ row }) => (
          <span className="flex max-w-80 min-w-0 flex-col">
            {/* The row opens the details too; this is its keyboard and screen-reader way in. */}
            <button
              type="button"
              onClick={() => setDetails(row.original)}
              className="truncate rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {row.original.subject}
            </button>
            <span className="truncate text-caption-sm text-muted-foreground">{row.original.body}</span>
          </span>
        ),
      },
      {
        id: "audience",
        header: "Audience",
        accessorFn: (blast) => blastAudienceLabel(blast.audience, queue),
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span>{blastAudienceLabel(row.original.audience, queue)}</span>
            <span className="text-caption-sm text-muted-foreground">{recipientsText(row.original)}</span>
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (blast) => delivery(blast).label,
        cell: ({ row }) => <BlastStatusChip blast={row.original} />,
      },
      {
        id: "date",
        // Figma says "Date sent"; a blast that wasn't emailed was only saved, so just "Date".
        header: "Date",
        accessorFn: (blast) => blast.sent_at ?? blast.created_at,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <span className="flex flex-col">
            <span className="whitespace-nowrap">{formatEventDateTime(row.original.sent_at ?? row.original.created_at)}</span>
            <span className="text-caption-sm text-muted-foreground">by {senderOf(row.original)}</span>
          </span>
        ),
      },
    ],
    [queue]
  )

  if (!blasts) {
    return (
      <p role="alert" className="text-body-sm text-danger">
        Couldn&apos;t load the blast history. Refresh the page to try again.
      </p>
    )
  }

  if (blasts.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">{sendButton}</div>
        {/* Figma `1598:14096`. */}
        <section aria-labelledby="blast-history" className="overflow-hidden rounded-xl border border-border bg-background">
          <h3 id="blast-history" className="bg-muted px-4 py-2 text-caption-sm text-muted-foreground">
            Blast history
          </h3>
          <div className="flex flex-col items-center gap-1 px-4 py-6 text-center">
            <p className="text-body-sm font-medium">No blasts yet</p>
            <p className="text-body-sm text-muted-foreground">Send an update to volunteers registered for this event.</p>
          </div>
        </section>
      </div>
    )
  }

  return (
    <>
      <DataTable
        data={blasts}
        columns={columns}
        initialSorting={[{ id: "date", desc: true }]}
        searchPlaceholder="Search blasts..."
        itemNoun="blasts"
        toolbar={sendButton}
        onRowClick={setDetails}
      />
      {details && <BlastDetailsDialog blast={details} queue={queue} onClose={() => setDetails(null)} />}
    </>
  )
}
