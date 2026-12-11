"use client"

import { DetailSection } from "@/components/common/data-display"
import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { formatDate } from "@/lib/format"

import type { VolunteerEventHistoryItem } from "../api/volunteerDetails"

export type VolunteerEventHistoryProps = {
  /** Every signup, latest event first. */
  events: VolunteerEventHistoryItem[]
  eventsAttended: number
  /** Credited hours from signups that are still registered and marked attended (src/lib/hours.ts). */
  hours: number
}

const hoursFormat = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 1 })

export function hoursText(hours: number): string {
  const text = hoursFormat.format(hours)
  return `${text} ${text === "1" ? "hour" : "hours"}`
}

const REGISTRATION_LABEL = {
  registered: "Registered",
  cancelled: "Cancelled",
  pending: "On waitlist",
  rejected: "Not accepted",
} as const
const ATTENDANCE_LABEL = { attended: "Attended", no_show: "No-show" } as const

const columns: DataTableColumnDef<VolunteerEventHistoryItem>[] = [
  {
    id: "event",
    header: "Event",
    accessorFn: (item) => item.event.title,
    cell: ({ row }) => (
      <>
        {row.original.event.title}
        {row.original.event.status === "cancelled" && <span className="text-muted-foreground"> (event cancelled)</span>}
      </>
    ),
  },
  {
    // ISO strings sort chronologically; the cell shows a readable date.
    id: "date",
    header: "Date",
    accessorFn: (item) => item.event.starts_at,
    cell: ({ getValue }) => formatDate(getValue<string>()),
  },
  { id: "signup", header: "Signup", accessorFn: (item) => REGISTRATION_LABEL[item.registrationStatus] },
  {
    id: "attendance",
    header: "Attendance",
    accessorFn: (item) => (item.attendance ? ATTENDANCE_LABEL[item.attendance] : "—"),
  },
  {
    // What the signup earned (src/lib/hours.ts): staff's figure, else the event's length; a dash unless attended.
    id: "hours",
    header: "Hours",
    accessorFn: (item) => item.hours,
    cell: ({ row }) => (row.original.attendance === "attended" ? hoursFormat.format(row.original.hours) : "—"),
  },
]

/** A volunteer's signups and what came of them, with the totals staff ask about. */
export function VolunteerEventHistory({ events, eventsAttended, hours }: VolunteerEventHistoryProps) {
  return (
    <DetailSection
      title="Event history"
      description={
        <>
          {eventsAttended} {eventsAttended === 1 ? "event" : "events"} attended · {hoursText(hours)}
        </>
      }
    >
      {events.length === 0 ? (
        <p className="text-body-sm text-muted-foreground">No event signups yet.</p>
      ) : (
        <DataTable data={events} columns={columns} searchable={false} itemNoun="signups" />
      )}
    </DetailSection>
  )
}
