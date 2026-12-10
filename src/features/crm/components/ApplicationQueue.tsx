"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useRef, useState } from "react"
import { ArrowRightIcon, ChevronRightIcon, DownloadIcon, XIcon } from "lucide-react"

import { CountBadge, PageHeader } from "@/components/common/data-display"
import { DataTable, type DataTableApi, type DataTableColumnDef } from "@/components/common/data-table"
import { Banner } from "@/components/ui/banner"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { downloadCsv } from "@/lib/download"
import { formatTableDate } from "@/lib/format"
import type { Enums } from "@/lib/supabase/database.types"

import type { ApplicationDecision } from "../api/applicationDecisions"
import type { ApplicationSummary } from "../api/applicationReview"
import { applicationsCsv } from "./applicationsCsv"
import { APPLICATION_STATUS_LABEL, ApplicationStatusBadge } from "./ApplicationStatusBadge"
import { BulkDecisionDialog } from "./BulkDecisionDialog"
import { applicantName, daysSince, formatDays, isOverdue, OVERDUE_AFTER_DAYS } from "./format"

export type ApplicationQueueProps = {
  applications: ApplicationSummary[]
  /** The request's time, read on the server so both renders agree on "days waiting". */
  now: number
  /** The organization's default rejection message, shown in the bulk reject dialog. */
  defaultMessage?: string | null
}

type Status = Enums<"volunteer_status">

/**
 * Figma has two tabs, "All" and "Rejected" ("nuke accepted tab"). A link can
 * still open the list narrowed to one status with ?status=…, e.g. the
 * dashboard's "Awaiting Review"; that narrowing shows as a removable filter.
 */
type View = { tab: "all" | "rejected"; status: Exclude<Status, "rejected"> | null }

function viewFor(param: string | null): View {
  if (param === "rejected") return { tab: "rejected", status: null }
  if (param === "pending" || param === "approved") return { tab: "all", status: param }
  return { tab: "all", status: null }
}

function paramFor(view: View): string | null {
  return view.tab === "rejected" ? "rejected" : view.status
}

const PAGE_SIZES = [10, 20, 50]

function buildColumns(now: number): DataTableColumnDef<ApplicationSummary>[] {
  return [
    {
      id: "name",
      header: "Name",
      accessorFn: applicantName,
      enableSorting: false,
      cell: ({ row, getValue }) => (
        <Link href={`/admin/applications/${row.original.id}`} className="underline-offset-4 hover:underline">
          {getValue<string>()}
        </Link>
      ),
    },
    {
      // Figma puts the only sort arrow on Email.
      id: "email",
      header: "Email",
      accessorFn: (a) => a.applicant?.email ?? "—",
    },
    {
      id: "status",
      header: "Status",
      enableSorting: false,
      // The label, so searching "new" finds new applications.
      accessorFn: (a) => APPLICATION_STATUS_LABEL[a.status],
      cell: ({ row }) => <ApplicationStatusBadge status={row.original.status} />,
    },
    {
      // Figma "Date": how long a new application has waited, or when a decided one was decided.
      id: "date",
      header: "Date",
      enableSorting: false,
      enableGlobalFilter: false,
      accessorFn: (a) => a.reviewedAt ?? a.submittedAt,
      cell: ({ row }) => {
        const application = row.original
        if (application.status !== "pending") return formatTableDate(application.reviewedAt ?? application.submittedAt)
        const days = formatDays(daysSince(application.submittedAt, now))
        return isOverdue(application, now) ? <span className="font-medium text-danger">{days}</span> : days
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

type BulkState = { decision: ApplicationDecision; applications: ApplicationSummary[]; clear: () => void }

/**
 * The review queue (Figma "Volunteer CRM" > Volunteer Applications). Rows
 * arrive new first, oldest first. Tick rows to accept or reject them together.
 */
export function ApplicationQueue({ applications, now, defaultMessage = null }: ApplicationQueueProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const param = searchParams.get("status")
  const [view, setView] = useState(() => viewFor(param))
  // Follow a link to this page with a different ?status= while it's open.
  const [seenParam, setSeenParam] = useState(param)
  if (param !== seenParam) {
    setSeenParam(param)
    setView(viewFor(param))
  }
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [bulk, setBulk] = useState<BulkState | null>(null)
  const tableApi = useRef<DataTableApi<ApplicationSummary>>(null)
  const columns = useMemo(() => buildColumns(now), [now])

  function show(next: View) {
    setView(next)
    const nextParam = paramFor(next)
    // The URL keeps the view, so reloading or sharing it opens the same list.
    window.history.replaceState(null, "", nextParam ? `${pathname}?status=${nextParam}` : pathname)
  }

  const overdue = useMemo(() => applications.filter((a) => isOverdue(a, now)).length, [applications, now])

  const visible = useMemo(() => {
    if (view.tab === "rejected") return applications.filter((a) => a.status === "rejected")
    return view.status ? applications.filter((a) => a.status === view.status) : applications
  }, [applications, view])

  function exportShown() {
    const rows = tableApi.current?.getShownRows() ?? visible
    downloadCsv("volunteer-applications.csv", applicationsCsv(rows, now))
  }

  return (
    <div className="flex flex-col gap-6">
      {overdue > 0 && !bannerDismissed && (
        <Banner
          role="status"
          onDismiss={() => setBannerDismissed(true)}
          dismissLabel="Dismiss this notice"
          action={
            view.status !== "pending" && (
              <Button onClick={() => show({ tab: "all", status: "pending" })}>
                View
                <ArrowRightIcon aria-hidden />
              </Button>
            )
          }
        >
          {overdue === 1 ? "1 application has" : `${overdue} applications have`} waited more than{" "}
          {OVERDUE_AFTER_DAYS} days.
        </Banner>
      )}

      <PageHeader
        breadcrumbs={[{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Applications" }]}
        breadcrumbsPlacement="top-bar"
        title="Volunteer Applications"
        actions={
          <Button variant="outline" size="lg" disabled={visible.length === 0} onClick={exportShown}>
            <DownloadIcon aria-hidden />
            Export
          </Button>
        }
      />

      <div className="flex flex-col gap-4">
        {/* The tab row scrolls inside itself on a narrow screen, so the page never scrolls sideways. */}
        <Tabs
          value={view.tab}
          onValueChange={(value) => show({ tab: value === "rejected" ? "rejected" : "all", status: null })}
          className="min-w-0 overflow-x-auto border-b"
        >
          <TabsList variant="line" aria-label="Filter by status">
            <TabsTrigger value="all">
              All <CountBadge count={applications.length} selected={view.tab === "all"} />
            </TabsTrigger>
            <TabsTrigger value="rejected">Rejected</TabsTrigger>
          </TabsList>
        </Tabs>

        <DataTable
          apiRef={tableApi}
          data={visible}
          columns={columns}
          searchPlaceholder="Search volunteers..."
          itemNoun="applications"
          pageSizeOptions={PAGE_SIZES}
          onRowClick={(application) => router.push(`/admin/applications/${application.id}`)}
          filters={
            view.status && (
              <Button
                variant="outline"
                aria-label={`Showing ${APPLICATION_STATUS_LABEL[view.status]} applications only. Show all`}
                onClick={() => show({ tab: "all", status: null })}
              >
                Status: {APPLICATION_STATUS_LABEL[view.status]}
                <XIcon aria-hidden />
              </Button>
            )
          }
          rowSelection={{
            getRowId: (application) => application.id,
            getRowLabel: applicantName,
            // Nobody decides their own application (the database refuses it too).
            canSelectRow: (application) => !application.isOwn,
            bulkActions: (selected, clear) => {
              // A row already in the chosen state is left out rather than refused.
              const toAccept = selected.filter((a) => a.status !== "approved")
              const toReject = selected.filter((a) => a.status !== "rejected")
              return (
                <>
                  <Button
                    size="sm"
                    variant="success"
                    disabled={toAccept.length === 0}
                    onClick={() => setBulk({ decision: "approved", applications: toAccept, clear })}
                  >
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={toReject.length === 0}
                    onClick={() => setBulk({ decision: "rejected", applications: toReject, clear })}
                  >
                    Reject
                  </Button>
                </>
              )
            },
          }}
        />
      </div>

      {bulk && (
        <BulkDecisionDialog
          decision={bulk.decision}
          applications={bulk.applications}
          defaultMessage={defaultMessage}
          onDecided={bulk.clear}
          onClose={() => setBulk(null)}
        />
      )}
    </div>
  )
}
