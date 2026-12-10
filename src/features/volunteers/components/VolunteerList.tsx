"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ChevronRightIcon, DownloadIcon, PlusIcon } from "lucide-react"

import { summarizeAvailability } from "@/components/common/availability-grid"
import { PageHeader, VOLUNTEER_STATUS_LABEL, VolunteerStatusChip } from "@/components/common/data-display"
import { DataTable, type DataTableApi, type DataTableColumnDef } from "@/components/common/data-table"
import { Button, buttonVariants } from "@/components/ui/button"
import type { VolunteerWithUser } from "@/lib/adapters"
import { downloadCsv } from "@/lib/download"
import { formatTableDate, fullName } from "@/lib/format"

import type { LastActiveByVolunteer } from "../api/lastActive"
import type { VolunteerAnswers } from "../api/volunteerAnswers"
import { filterOptions, matchesFilters, NO_FILTERS, type VolunteerFilters } from "../utils/volunteerFilters"
import { volunteersCsv } from "../utils/volunteersCsv"
import { VolunteerFilterMenu } from "./VolunteerFilterMenu"
import { VolunteerProfileFlyout } from "./VolunteerProfileFlyout"

export type VolunteerListProps = {
  volunteers: VolunteerWithUser[]
  /** Each volunteer's latest application answers, for the Filters menu's "Custom fields". */
  answers?: VolunteerAnswers
  /** Each volunteer's Last Active (null for never). Left out when it couldn't be loaded: the column shows a dash. */
  lastActive?: LastActiveByVolunteer
  /** Admins add volunteers by inviting them (Settings > Team); managers can't. */
  canInvite?: boolean
  /** "page": the directory is the page, with its own title. "section": it sits under the CRM home. */
  heading?: "page" | "section"
}

const PAGE_SIZES = [10, 20, 50]

// Location, availability and skills stay out of the table but are still
// searched, so "tutoring" finds who can tutor.
const HIDDEN_COLUMNS = { location: false, availability: false, skills: false }

const nameOf = ({ user }: VolunteerWithUser) => fullName(user) || "Unnamed volunteer"

// Unnamed volunteers (a hidden user row) go last rather than among the U's.
function byName(a: VolunteerWithUser, b: VolunteerWithUser) {
  const [first, second] = [fullName(a.user), fullName(b.user)]
  if (!first || !second) return Number(!first) - Number(!second)
  return first.localeCompare(second, "en", { sensitivity: "base" })
}

/** "Never" for someone who hasn't attended an event; a dash when the dates couldn't be loaded. */
function lastActiveText(lastActive: LastActiveByVolunteer | undefined, id: string): string {
  if (!lastActive) return "—"
  const date = lastActive[id]
  return date ? formatTableDate(date) : "Never"
}

function buildColumns(
  open: (volunteer: VolunteerWithUser) => void,
  lastActive: LastActiveByVolunteer | undefined
): DataTableColumnDef<VolunteerWithUser>[] {
  return [
    // Figma "Volunteer Directory": Name, Email (the only sort arrow), Status, Date. An open
    // comment on the frame reads "name email status last active", so Date is Last Active.
    { id: "name", header: "Name", enableSorting: false, accessorFn: nameOf },
    { id: "email", header: "Email", accessorFn: (v) => v.user?.email ?? "—" },
    {
      id: "status",
      header: "Status",
      enableSorting: false,
      // The label, so searching "active" finds approved volunteers.
      accessorFn: (v) => VOLUNTEER_STATUS_LABEL[v.status],
      cell: ({ row }) => <VolunteerStatusChip status={row.original.status} />,
    },
    { id: "location", header: "Location", accessorFn: (v) => v.location ?? "" },
    { id: "availability", header: "Availability", accessorFn: (v) => summarizeAvailability(v.availability) },
    { id: "skills", header: "Skills", accessorFn: (v) => v.skills.join(", ") },
    {
      // The latest event they attended. No sort arrow in Figma.
      id: "lastActive",
      header: "Last Active",
      enableSorting: false,
      enableGlobalFilter: false,
      accessorFn: (v) => lastActiveText(lastActive, v.id),
    },
    {
      id: "open",
      header: () => <span className="sr-only">Open</span>,
      enableSorting: false,
      enableGlobalFilter: false,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Open ${nameOf(row.original)}'s profile`}
            onClick={() => open(row.original)}
            className="text-muted-foreground hover:text-foreground"
          >
            <ChevronRightIcon aria-hidden className="size-4" />
          </Button>
        </div>
      ),
    },
  ]
}

/**
 * Figma "Volunteer CRM" > Volunteer Directory. Clicking a row opens the
 * volunteer's profile in a flyout; the URL carries ?volunteer=<id>, so a link
 * (e.g. the "Volunteer accepted!" toast) can open it too.
 */
export function VolunteerList({
  volunteers,
  answers,
  lastActive,
  canInvite = false,
  heading = "page",
}: VolunteerListProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const param = searchParams.get("volunteer")
  const [openId, setOpenId] = useState(param)
  // Follow Back/Forward, or a link to this page with another ?volunteer=.
  const [seenParam, setSeenParam] = useState(param)
  if (param !== seenParam) {
    setSeenParam(param)
    setOpenId(param)
  }
  // Back right after opening can come before the router has rendered the
  // pushState below, so the search params never change: follow the address.
  useEffect(() => {
    const follow = () => setOpenId(new URLSearchParams(window.location.search).get("volunteer"))
    window.addEventListener("popstate", follow)
    return () => window.removeEventListener("popstate", follow)
  }, [])

  const [filters, setFilters] = useState<VolunteerFilters>(NO_FILTERS)
  const tableApi = useRef<DataTableApi<VolunteerWithUser>>(null)
  const open = useCallback(
    (volunteer: VolunteerWithUser) => {
      setOpenId(volunteer.id)
      // A history entry, so Back closes the flyout.
      window.history.pushState(null, "", `${pathname}?volunteer=${volunteer.id}`)
    },
    [pathname]
  )
  const columns = useMemo(() => buildColumns(open, lastActive), [open, lastActive])

  function close() {
    setOpenId(null)
    window.history.replaceState(null, "", pathname)
  }

  // Name has no sort arrow in Figma, so the rows arrive in name order instead.
  const sorted = useMemo(() => [...volunteers].sort(byName), [volunteers])
  const options = useMemo(() => filterOptions(volunteers, answers), [volunteers, answers])
  const visible = useMemo(
    () => sorted.filter((v) => matchesFilters(v, filters, answers?.byVolunteer[v.id])),
    [sorted, filters, answers]
  )

  function exportRows(rows: VolunteerWithUser[]) {
    downloadCsv("volunteers.csv", volunteersCsv(rows, lastActive))
  }

  const actions = (
    <>
      <Button
        variant="outline"
        size="lg"
        disabled={visible.length === 0}
        onClick={() => exportRows(tableApi.current?.getShownRows() ?? visible)}
      >
        <DownloadIcon aria-hidden />
        Export
      </Button>
      {canInvite && (
        <Link href="/admin/settings/team" className={buttonVariants({ size: "lg" })}>
          <PlusIcon aria-hidden />
          Add volunteer
        </Link>
      )}
    </>
  )

  return (
    <div className="flex flex-col gap-6">
      {heading === "page" ? (
        <PageHeader
          breadcrumbs={[{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Directory" }]}
          breadcrumbsPlacement="top-bar"
          title="Volunteer Directory"
          actions={actions}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-header-lg">Volunteer Directory</h2>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      )}

      <DataTable
        apiRef={tableApi}
        data={visible}
        columns={columns}
        initialColumnVisibility={HIDDEN_COLUMNS}
        searchPlaceholder="Search volunteers..."
        itemNoun="volunteers"
        pageSizeOptions={PAGE_SIZES}
        filters={<VolunteerFilterMenu filters={filters} onChange={setFilters} options={options} />}
        onRowClick={open}
        rowSelection={{
          getRowId: (volunteer) => volunteer.id,
          getRowLabel: nameOf,
          bulkActions: (selected) => (
            <Button size="sm" variant="outline" onClick={() => exportRows(selected)}>
              <DownloadIcon aria-hidden />
              Export
            </Button>
          ),
        }}
      />

      <VolunteerProfileFlyout
        volunteerId={openId}
        preview={volunteers.find((v) => v.id === openId)}
        previewLastActive={openId && lastActive ? (lastActive[openId] ?? null) : undefined}
        onClose={close}
      />
    </div>
  )
}
