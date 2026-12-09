"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { ChevronRightIcon, InfoIcon } from "lucide-react"

import { InitialsAvatar, VOLUNTEER_STATUS_LABEL } from "@/components/common/data-display"
import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatDate, fullName } from "@/lib/format"
import type { Enums } from "@/lib/supabase/database.types"

import type { ApplicationSummary } from "../api/applicationReview"
import { ApplicationStatusBadge } from "./ApplicationStatusBadge"
import { daysSince, formatDays } from "./format"

export type ApplicationQueueProps = {
  applications: ApplicationSummary[]
  /** The request's time, read on the server so both renders agree on "days waiting". */
  now: number
}

type Status = Enums<"volunteer_status">
type Tab = "all" | Status

const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: VOLUNTEER_STATUS_LABEL.pending },
  { value: "approved", label: VOLUNTEER_STATUS_LABEL.approved },
  { value: "rejected", label: VOLUNTEER_STATUS_LABEL.rejected },
]

/** A pending application is overdue once it has waited longer than this. */
export const OVERDUE_AFTER_DAYS = 7

function applicantName(application: ApplicationSummary) {
  return fullName(application.applicant) || application.applicant?.email || "Unknown applicant"
}

function buildColumns(now: number): DataTableColumnDef<ApplicationSummary>[] {
  return [
    {
      id: "name",
      header: "Applicant",
      accessorFn: applicantName,
      cell: ({ row, getValue }) => (
        <span className="flex items-center gap-2.5">
          <InitialsAvatar name={getValue<string>()} />
          <Link
            href={`/admin/applications/${row.original.id}`}
            className="font-medium underline-offset-4 hover:underline"
          >
            {getValue<string>()}
          </Link>
        </span>
      ),
    },
    {
      id: "email",
      header: "Email",
      accessorFn: (a) => a.applicant?.email ?? "—",
      cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span>,
    },
    {
      id: "status",
      header: "Status",
      // The label, so searching "pending" finds pending applications.
      accessorFn: (a) => VOLUNTEER_STATUS_LABEL[a.status],
      cell: ({ row }) => <ApplicationStatusBadge status={row.original.status} />,
    },
    {
      // ISO strings sort chronologically; the cell shows a readable date.
      id: "submitted",
      header: "Submitted",
      accessorKey: "submittedAt",
      enableGlobalFilter: false,
      cell: ({ getValue }) => formatDate(getValue<string>()),
    },
    {
      // Only pending applications are waiting on anyone. Decided ones sort last.
      id: "waiting",
      header: "Waiting",
      accessorFn: (a) => (a.status === "pending" ? daysSince(a.submittedAt, now) : -1),
      enableGlobalFilter: false,
      cell: ({ getValue }) => {
        const days = getValue<number>()
        if (days < 0) return <span className="text-muted-foreground">—</span>
        return days > OVERDUE_AFTER_DAYS ? (
          <span className="font-medium text-destructive">{formatDays(days)}</span>
        ) : (
          formatDays(days)
        )
      },
    },
    {
      id: "open",
      header: () => <span className="sr-only">Open</span>,
      enableSorting: false,
      enableGlobalFilter: false,
      cell: ({ row }) => (
        <Link
          href={`/admin/applications/${row.original.id}`}
          aria-label={`Open ${applicantName(row.original)}'s application`}
          className="flex justify-end text-muted-foreground hover:text-foreground"
        >
          <ChevronRightIcon aria-hidden className="size-4" />
        </Link>
      ),
    },
  ]
}

/**
 * The review queue (Figma "Volunteer CRM" > Applications). Rows arrive pending
 * first, oldest first; the tabs narrow by status and the headers re-sort.
 */
export function ApplicationQueue({ applications, now }: ApplicationQueueProps) {
  const [tab, setTab] = useState<Tab>("all")
  const columns = useMemo(() => buildColumns(now), [now])

  const counts = useMemo(() => {
    const byStatus: Record<Tab, number> = { all: applications.length, pending: 0, approved: 0, rejected: 0 }
    for (const application of applications) byStatus[application.status] += 1
    return byStatus
  }, [applications])

  const overdue = useMemo(
    () =>
      applications.filter((a) => a.status === "pending" && daysSince(a.submittedAt, now) > OVERDUE_AFTER_DAYS).length,
    [applications, now],
  )

  const visible = useMemo(
    () => (tab === "all" ? applications : applications.filter((a) => a.status === tab)),
    [applications, tab],
  )

  return (
    <div className="flex flex-col gap-4">
      {overdue > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-info-border/30 bg-info-muted px-3 py-2 text-info"
        >
          <p className="flex items-center gap-2 text-body-sm">
            <InfoIcon aria-hidden className="size-4 shrink-0" />
            {overdue === 1 ? "1 application has" : `${overdue} applications have`} waited more than{" "}
            {OVERDUE_AFTER_DAYS} days.
          </p>
          {tab !== "pending" && (
            <Button size="sm" onClick={() => setTab("pending")}>
              View
            </Button>
          )}
        </div>
      )}

      {/* The tab row scrolls inside itself on a narrow screen, so the page never scrolls sideways. */}
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="min-w-0 overflow-x-auto">
        <TabsList variant="line" aria-label="Filter by status">
          {TABS.map(({ value, label }) => (
            <TabsTrigger key={value} value={value}>
              {label}
              <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">
                {counts[value]}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <DataTable data={visible} columns={columns} searchPlaceholder="Search volunteers..." itemNoun="applications" />
    </div>
  )
}
