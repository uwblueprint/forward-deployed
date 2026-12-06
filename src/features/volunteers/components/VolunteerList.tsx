"use client"

import Link from "next/link"
import { ChevronRightIcon } from "lucide-react"

import { summarizeAvailability } from "@/components/common/availability-grid"
import { InitialsAvatar, VOLUNTEER_STATUS_LABEL, VolunteerStatusChip } from "@/components/common/data-display"
import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import type { VolunteerWithUser } from "@/lib/adapters"
import { formatDate, fullName } from "@/lib/format"

export type VolunteerListProps = {
  volunteers: VolunteerWithUser[]
}

const nameOf = ({ user }: VolunteerWithUser) => fullName(user)

// Figma "Volunteer CRM" > Volunteer Directory. Availability and skills stay
// out of the table but are still searched, so "tutoring" finds who can tutor.
const HIDDEN_COLUMNS = { availability: false, skills: false }

const columns: DataTableColumnDef<VolunteerWithUser>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (v) => nameOf(v) || "—",
    cell: ({ row, getValue }) => (
      <span className="flex items-center gap-2.5">
        <InitialsAvatar name={nameOf(row.original)} />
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
    accessorFn: (v) => summarizeAvailability(v.availability) || "—",
  },
  {
    id: "skills",
    header: "Skills",
    enableSorting: false,
    accessorFn: (v) => v.skills.join(", ") || "—",
  },
  {
    // ISO strings sort chronologically; the cell shows a readable date.
    // The sign-up date. "Joined" is the approval date, shown on the profile.
    id: "signedUp",
    header: "Signed up",
    accessorKey: "created_at",
    cell: ({ getValue }) => formatDate(getValue<string>()),
  },
  {
    id: "open",
    header: () => <span className="sr-only">Open</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => (
      <Link
        href={`/admin/volunteers/${row.original.id}`}
        aria-label={`Open ${nameOf(row.original) || "this volunteer"}'s profile`}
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
