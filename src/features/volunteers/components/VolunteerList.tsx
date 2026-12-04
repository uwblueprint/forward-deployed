"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"

import { InitialsAvatar, VOLUNTEER_STATUS_LABEL, VolunteerStatusChip } from "@/components/common/data-display"
import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import type { VolunteerWithUser, Weekday } from "@/lib/adapters"

export type VolunteerListProps = {
  volunteers: VolunteerWithUser[]
}

// Fixed locale and zone so server and client render the same text. Same zone as the profile page.
const joinedFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "America/Toronto" })

const WEEKDAY_ORDER: Weekday[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

function fullName({ user }: VolunteerWithUser) {
  return [user?.first_name, user?.last_name].filter(Boolean).join(" ")
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

// Figma "Volunteer CRM" > Volunteer Directory. Availability and skills stay
// out of the table but are still searched, so "tutoring" finds who can tutor.
const HIDDEN_COLUMNS = { availability: false, skills: false }

const columns: DataTableColumnDef<VolunteerWithUser>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (v) => fullName(v) || "—",
    cell: ({ row, getValue }) => (
      <span className="flex items-center gap-2.5">
        <InitialsAvatar name={fullName(row.original)} />
        <Link href={`/admin/volunteers/${row.original.id}`} className="font-medium underline-offset-4 hover:underline">
          {getValue<string>()}
        </Link>
      </span>
    ),
  },
  {
    id: "email",
    header: "Email",
    accessorFn: (v) => v.user?.email ?? "—",
    cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span>,
  },
  {
    id: "status",
    header: "Status",
    // The label, so searching "approved" finds approved volunteers.
    accessorFn: (v) => VOLUNTEER_STATUS_LABEL[v.status],
    cell: ({ row }) => <VolunteerStatusChip status={row.original.status} />,
  },
  { id: "location", header: "Location", accessorFn: (v) => v.location ?? "—" },
  {
    id: "availability",
    header: "Availability",
    enableSorting: false,
    accessorFn: (v) =>
      WEEKDAY_ORDER.filter((day) => v.availability_days.includes(day))
        .map((day) => capitalize(day.slice(0, 3)))
        .join(", ") || "—",
  },
  {
    id: "skills",
    header: "Skills",
    enableSorting: false,
    accessorFn: (v) => v.skills.join(", ") || "—",
  },
  {
    // ISO strings sort chronologically; the cell shows a readable date.
    id: "joined",
    header: "Joined",
    accessorKey: "created_at",
    cell: ({ getValue }) => joinedFormat.format(new Date(getValue<string>())),
  },
  {
    id: "open",
    header: () => <span className="sr-only">Open</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => (
      <Link
        href={`/admin/volunteers/${row.original.id}`}
        aria-label={`Open ${fullName(row.original) || "this volunteer"}'s profile`}
        className="flex justify-end text-muted-foreground hover:text-foreground"
      >
        <ChevronRightIcon aria-hidden className="size-4" />
      </Link>
    ),
  },
]

export function VolunteerList({ volunteers }: VolunteerListProps) {
  return (
    <DataTable
      data={volunteers}
      columns={columns}
      initialSorting={[{ id: "name", desc: false }]}
      initialColumnVisibility={HIDDEN_COLUMNS}
      searchPlaceholder="Search volunteers"
      itemNoun="volunteers"
    />
  )
}
