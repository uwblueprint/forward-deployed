"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckIcon, DownloadIcon, EllipsisIcon, PencilIcon, XIcon } from "lucide-react"
import { useMemo, useState, useTransition } from "react"

import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { MetricCard } from "@/components/common/metrics"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import type { Event } from "@/lib/adapters/types"
import { fullName } from "@/lib/format"
import type { Enums } from "@/lib/supabase/database.types"

import { cancelRegistrationAction, setAttendanceBulkAction } from "../api/actions"
import type { AttendanceStatus, EventRegistration } from "../api/eventRegistrations"
import { formatEventHours } from "../utils/formatStaffEvent"
import { rosterCsv, rosterFileName } from "../utils/rosterCsv"
import { AddVolunteerButton } from "./AddVolunteerDialog"
import { AttendanceSelect } from "./AttendanceSelect"
import { attendanceErrorMessage, staffCancellationErrorMessage } from "./eventErrorMessages"
import { EventPreviewButton } from "./EventPreviewDialog"
import { RegistrationDetailsDialog, RegistrationStatusChip } from "./RegistrationDetailsDialog"
import { RosterFilters, type RosterFilterOption } from "./RosterFilters"

export type EventOverviewCardProps = {
  event: Event
  /** Null when the sign-ups couldn't be loaded. */
  registrations: EventRegistration[] | null
  /** Attendance can only be recorded once the event has started. */
  started: boolean
  /** The time the page was rendered, for the View Event status chip. */
  now: number
}

const nameOf = (registration: EventRegistration) => fullName(registration.volunteer?.user) || "Unnamed volunteer"
const emailOf = (registration: EventRegistration) => registration.volunteer?.user?.email ?? "—"

type SignUpFilter = Enums<"registration_status">
const SIGN_UP_FILTERS: RosterFilterOption<SignUpFilter>[] = [
  { value: "registered", label: "Registered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "pending", label: "Pending review" },
  { value: "rejected", label: "Rejected" },
]
// Reviewing sign-ups isn't built here, so these only show up as filters when an event has some.
const REVIEW_STATUSES: SignUpFilter[] = ["pending", "rejected"]

type AttendanceFilter = "unrecorded" | AttendanceStatus
const ATTENDANCE_FILTERS: RosterFilterOption<AttendanceFilter>[] = [
  { value: "unrecorded", label: "Not recorded" },
  { value: "attended", label: "Attended" },
  { value: "no_show", label: "No Show" },
]

function attendanceFilterOf(registration: EventRegistration): AttendanceFilter {
  return registration.attendance_status === "attended" || registration.attendance_status === "no_show"
    ? registration.attendance_status
    : "unrecorded"
}

function download(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

/** Staff can cancel a sign-up while the event takes sign-ups and nobody has recorded attendance. */
function canCancel(event: Pick<Event, "status">, registration: EventRegistration): boolean {
  return event.status === "published" && registration.status === "registered" && registration.attendance_status === null
}

function RowMenu({
  registration,
  cancellable,
  onDetails,
  onCancel,
}: {
  registration: EventRegistration
  cancellable: boolean
  onDetails: () => void
  onCancel: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button type="button" variant="ghost" size="icon" aria-label={`Actions for ${nameOf(registration)}`} />}
      >
        <EllipsisIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-48">
        <DropdownMenuItem onClick={onDetails}>View registration</DropdownMenuItem>
        {registration.volunteer && (
          <DropdownMenuItem render={<Link href={`/admin/volunteers/${registration.volunteer.id}`} />}>
            View profile
          </DropdownMenuItem>
        )}
        {cancellable && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={onCancel}>
              Cancel sign-up
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CancelSignUpDialog({ registration, onClose }: { registration: EventRegistration; onClose: () => void }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const name = nameOf(registration)

  function confirm() {
    setError(null)
    startSaving(async () => {
      const result = await cancelRegistrationAction(registration.id)
      if (!result.ok) {
        setError(staffCancellationErrorMessage(result.error))
        router.refresh()
        return
      }
      toast.success(`${name}'s sign-up was cancelled.`)
      onClose()
      router.refresh()
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel {name}&apos;s sign-up?</DialogTitle>
          <DialogDescription>
            Their spot opens up for someone else. You can sign them up again later with Add Volunteer.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
            {error ? "Close" : "Keep sign-up"}
          </DialogClose>
          <Button type="button" variant="destructive" disabled={saving} onClick={confirm}>
            {saving ? "Cancelling…" : "Cancel sign-up"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The right-hand card of the Manage Event page (Figma "Event Management", 2nd
 * iteration: `1495:113659` Volunteers, `1587:39646` Attendance): View Event,
 * Export and Edit Event; sign-ups against capacity; the roster with a details
 * dialog, a row menu and Add Volunteer; and attendance as a status menu per
 * row. Marking someone attended is what gives them hours (the event's
 * length), so attendance opens once the event has started and never for a
 * cancelled sign-up (the server refuses both).
 *
 * Not built in this pass: the Waitlist metric and Pending Review (sign-ups
 * waiting for review only show as rows), Blasts and Send Blast, and editable
 * hours.
 */
export function EventOverviewCard({ event, registrations, started, now }: EventOverviewCardProps) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [details, setDetails] = useState<EventRegistration | null>(null)
  const [cancelling, setCancelling] = useState<EventRegistration | null>(null)
  const [signUpFilter, setSignUpFilter] = useState<SignUpFilter[]>(["registered"])
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceFilter[]>(ATTENDANCE_FILTERS.map((f) => f.value))
  const [bulkSaving, startBulk] = useTransition()

  const active = useMemo(() => (registrations ?? []).filter((r) => r.status === "registered"), [registrations])
  const signUps = useMemo(
    () => (registrations ?? []).filter((r) => signUpFilter.includes(r.status)),
    [registrations, signUpFilter]
  )
  const attendees = useMemo(
    () => active.filter((r) => attendanceFilter.includes(attendanceFilterOf(r))),
    [active, attendanceFilter]
  )
  const signUpOptions = useMemo(
    () =>
      SIGN_UP_FILTERS.filter(
        (option) => !REVIEW_STATUSES.includes(option.value) || registrations?.some((r) => r.status === option.value)
      ),
    [registrations]
  )
  const eventHours = formatEventHours(event)

  const volunteerColumns = useMemo<DataTableColumnDef<EventRegistration>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: nameOf,
        cell: ({ row }) => (
          <span className="flex flex-wrap items-center gap-2">
            {/* The row opens the details too; this is its keyboard and screen-reader way in. */}
            <button
              type="button"
              onClick={() => setDetails(row.original)}
              className="rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {nameOf(row.original)}
            </button>
            {row.original.status !== "registered" && <RegistrationStatusChip registration={row.original} />}
          </span>
        ),
      },
      { id: "email", header: "Email", accessorFn: emailOf },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => (
          // The menu's items render in a portal, but their clicks still bubble to the row in
          // React; stop them here so choosing an item doesn't also open the details.
          <div className="flex justify-end" onClick={(clickEvent) => clickEvent.stopPropagation()}>
            <RowMenu
              registration={row.original}
              cancellable={canCancel(event, row.original)}
              onDetails={() => setDetails(row.original)}
              onCancel={() => setCancelling(row.original)}
            />
          </div>
        ),
      },
    ],
    [event]
  )

  const attendanceColumns = useMemo<DataTableColumnDef<EventRegistration>[]>(
    () => [
      { id: "name", header: "Name", accessorFn: nameOf },
      { id: "email", header: "Email", accessorFn: emailOf },
      {
        id: "status",
        header: "Status",
        accessorFn: (r) => ATTENDANCE_FILTERS.find((f) => f.value === attendanceFilterOf(r))?.label,
        cell: ({ row }) => (
          <AttendanceSelect
            registrationId={row.original.id}
            volunteerName={nameOf(row.original)}
            attendance={row.original.attendance_status}
            disabled={!started}
            onError={setError}
          />
        ),
      },
      {
        // Read-only: anyone marked attended gets the event's length unless hours were set for them.
        id: "hours",
        header: "Hours",
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) =>
          row.original.attendance_status === "attended" ? (
            <span className="tabular-nums">
              {row.original.hours == null ? eventHours : String(Number(row.original.hours))}
            </span>
          ) : (
            <span className="text-muted-foreground">
              <span aria-hidden>—</span>
              <span className="sr-only">None</span>
            </span>
          ),
      },
    ],
    [eventHours, started]
  )

  function markMany(selected: EventRegistration[], attendance: AttendanceStatus, clear: () => void) {
    setError(null)
    startBulk(async () => {
      const result = await setAttendanceBulkAction(
        event.id,
        selected.map((r) => r.id),
        attendance
      )
      if (!result.ok) {
        setError(attendanceErrorMessage(result.error))
      } else {
        const label = attendance === "attended" ? "attended" : "no-show"
        const { updated } = result.data
        toast.success(`Marked ${updated} ${updated === 1 ? "volunteer" : "volunteers"} as ${label}.`)
        clear()
      }
      router.refresh()
    })
  }

  const count = event.capacity == null ? String(active.length) : `${active.length}/${event.capacity}`
  const nobody =
    event.status === "draft" ? "Volunteers can sign up once the event is published." : "No one has signed up yet."
  // Only a published event takes sign-ups; drafts are hidden, cancelled and completed are final.
  const addVolunteer = event.status === "published" && <AddVolunteerButton eventId={event.id} eventTitle={event.title} />

  return (
    <section
      aria-labelledby="event-overview"
      className="flex min-w-0 flex-col gap-6 rounded-xl border border-border bg-card p-4 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="event-overview" className="text-header-sm">
          Event overview
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <EventPreviewButton event={event} now={now} />
          <Button
            type="button"
            variant="outline"
            disabled={!registrations || registrations.length === 0}
            onClick={() => registrations && download(rosterFileName(event.title), rosterCsv(registrations))}
          >
            <DownloadIcon aria-hidden data-icon="inline-start" />
            Export
          </Button>
          {event.status !== "cancelled" && (
            <Link href={`/admin/events/${event.id}/edit`} className={buttonVariants()}>
              <PencilIcon aria-hidden data-icon="inline-start" />
              Edit Event
            </Link>
          )}
        </div>
      </div>

      {registrations ? (
        <>
          <MetricCard label="Volunteers registered" value={count} className="w-full sm:w-53" />

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Tabs defaultValue="volunteers" className="gap-4">
            <TabsList variant="line">
              <TabsTrigger value="volunteers">Volunteers</TabsTrigger>
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
            </TabsList>

            <TabsContent value="volunteers">
              {registrations.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-body-sm text-muted-foreground">{nobody}</p>
                  {addVolunteer}
                </div>
              ) : (
                <DataTable
                  data={signUps}
                  columns={volunteerColumns}
                  initialSorting={[{ id: "name", desc: false }]}
                  searchPlaceholder="Search volunteers..."
                  itemNoun="sign-ups"
                  filters={
                    <RosterFilters
                      label="Sign-ups"
                      options={signUpOptions}
                      selected={signUpFilter}
                      onChange={setSignUpFilter}
                    />
                  }
                  toolbar={addVolunteer || undefined}
                  onRowClick={setDetails}
                  rowSelection={{
                    getRowId: (r) => r.id,
                    getRowLabel: nameOf,
                    bulkActions: (selected) => (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => download(rosterFileName(event.title), rosterCsv(selected))}
                      >
                        <DownloadIcon aria-hidden data-icon="inline-start" />
                        Export selected
                      </Button>
                    ),
                  }}
                />
              )}
            </TabsContent>

            <TabsContent value="attendance" className="flex flex-col gap-4">
              {active.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-body-sm text-muted-foreground">{nobody}</p>
                  {addVolunteer}
                </div>
              ) : (
                <>
                  {!started && (
                    <p className="text-body-sm text-muted-foreground">Attendance can be recorded once the event starts.</p>
                  )}
                  <DataTable
                    data={attendees}
                    columns={attendanceColumns}
                    initialSorting={[{ id: "name", desc: false }]}
                    searchPlaceholder="Search volunteers..."
                    itemNoun="volunteers"
                    filters={
                      <RosterFilters
                        label="Attendance"
                        options={ATTENDANCE_FILTERS}
                        selected={attendanceFilter}
                        onChange={setAttendanceFilter}
                      />
                    }
                    toolbar={addVolunteer || undefined}
                    rowSelection={
                      started
                        ? {
                            getRowId: (r) => r.id,
                            getRowLabel: nameOf,
                            bulkActions: (selected, clear) => (
                              <>
                                <Button
                                  type="button"
                                  variant="success"
                                  size="sm"
                                  disabled={bulkSaving}
                                  onClick={() => markMany(selected, "attended", clear)}
                                >
                                  <CheckIcon aria-hidden data-icon="inline-start" />
                                  Mark Attended
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={bulkSaving}
                                  onClick={() => markMany(selected, "no_show", clear)}
                                >
                                  <XIcon aria-hidden data-icon="inline-start" />
                                  Mark No Show
                                </Button>
                              </>
                            ),
                          }
                        : undefined
                    }
                  />
                </>
              )}
            </TabsContent>
          </Tabs>

          {details && <RegistrationDetailsDialog registration={details} onClose={() => setDetails(null)} />}
          {cancelling && <CancelSignUpDialog registration={cancelling} onClose={() => setCancelling(null)} />}
        </>
      ) : (
        <p role="alert" className="text-body-sm text-danger">
          Couldn&apos;t load sign-ups. Refresh the page to try again.
        </p>
      )}
    </section>
  )
}
