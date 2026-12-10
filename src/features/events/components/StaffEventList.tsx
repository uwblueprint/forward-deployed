"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"
import { useMemo } from "react"

import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import type { Event } from "@/lib/adapters/types"
import { formatDate } from "@/lib/format"
import { publicFileUrl } from "@/lib/storage"

import { formatCompactTimeRange } from "../utils/formatStaffEvent"
import { EventThumbnail } from "./EventThumbnail"
import { StaffEventStatusChip, staffEventStatus } from "./StaffEventStatusChip"

export type StaffEventListProps = {
  events: Event[]
  /** The time the page was rendered, so the server and the browser agree on which events have ended. */
  now: number
}

function signups(event: Event): string {
  const count = event.registration_count ?? 0
  return event.capacity == null ? String(count) : `${count} / ${event.capacity}`
}

function columnsFor(now: number): DataTableColumnDef<Event>[] {
  return [
    {
      id: "title",
      header: "Event",
      accessorKey: "title",
      cell: ({ row }) => (
        <span className="flex items-center gap-3">
          {/* No list frame exists; a small cover helps tell events apart, like the tiles. */}
          <EventThumbnail
            src={publicFileUrl("event-covers", row.original.cover_image_path)}
            className="size-10 rounded-lg [&>svg]:size-4"
          />
          <span className="flex min-w-0 flex-col">
            <Link
              href={`/admin/events/${row.original.id}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {row.original.title}
            </Link>
            {row.original.host_name && (
              <span className="text-caption-md text-muted-foreground">{row.original.host_name}</span>
            )}
          </span>
        </span>
      ),
    },
    {
      // ISO strings sort chronologically; the cell shows a readable date.
      id: "date",
      header: "Date",
      accessorKey: "starts_at",
      cell: ({ row }) => (
        <span className="flex flex-col">
          {formatDate(row.original.starts_at)}
          <span className="text-caption-md text-muted-foreground">{formatCompactTimeRange(row.original)}</span>
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      // The label, so searching "draft" finds drafts.
      accessorFn: (event) => staffEventStatus(event, now).label,
      cell: ({ row }) => <StaffEventStatusChip event={row.original} now={now} />,
    },
    {
      id: "signups",
      header: "Sign-ups",
      accessorFn: (event) => event.registration_count ?? 0,
      enableGlobalFilter: false,
      cell: ({ row }) => signups(row.original),
    },
    { id: "category", header: "Category", accessorFn: (event) => event.category ?? "—" },
    { id: "location", header: "Location", accessorFn: (event) => event.location ?? "—" },
    {
      id: "open",
      header: () => <span className="sr-only">Open</span>,
      enableSorting: false,
      enableGlobalFilter: false,
      cell: ({ row }) => (
        <Link
          href={`/admin/events/${row.original.id}`}
          aria-label={`Open ${row.original.title}`}
          className="flex justify-end text-muted-foreground hover:text-foreground"
        >
          <ChevronRightIcon aria-hidden className="size-4" />
        </Link>
      ),
    },
  ]
}

/** The staff Events page in list view. The page's own search box filters `events`. */
export function StaffEventList({ events, now }: StaffEventListProps) {
  const columns = useMemo(() => columnsFor(now), [now])

  return (
    <DataTable
      data={events}
      columns={columns}
      initialSorting={[{ id: "date", desc: true }]}
      searchable={false}
      itemNoun="events"
    />
  )
}
