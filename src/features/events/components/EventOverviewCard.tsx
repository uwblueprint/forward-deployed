"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckIcon, DownloadIcon, EllipsisIcon, PencilIcon, XIcon } from "lucide-react"
import { useId, useMemo, useState, useTransition } from "react"

import { CountBadge } from "@/components/common/data-display"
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
import { downloadCsv } from "@/lib/download"
import { creditedHours } from "@/lib/hours"
import type { Enums } from "@/lib/supabase/database.types"

import { cancelRegistrationAction, setAttendanceBulkAction } from "../api/actions"
import type { EventBlast } from "../api/eventBlasts"
import type { AttendanceStatus, EventRegistration } from "../api/eventRegistrations"
import type { EventRoleSummary } from "../api/eventResources"
import { eventLengthHours, formatHours } from "../utils/formatStaffEvent"
import { hasReviewQueue, reviewQueueLabel } from "../utils/reviewQueue"
import { rosterCsv, rosterFileName } from "../utils/rosterCsv"
import { AddVolunteerButton } from "./AddVolunteerDialog"
import { AttendanceSelect } from "./AttendanceSelect"
import { BlastsTab } from "./BlastsTab"
import { attendanceErrorMessage, staffCancellationErrorMessage } from "./eventErrorMessages"
import { EventPreviewButton } from "./EventPreviewDialog"
import { HoursField } from "./HoursField"
import { PendingReviewTab } from "./PendingReviewTab"
import { nameOfRegistration, RegistrationDetailsDialog, RegistrationStatusChip } from "./RegistrationDetailsDialog"
import { RoleSelect } from "./RoleSelect"
import { RosterFilters, type RosterFilterOption } from "./RosterFilters"
import { SendBlastButton } from "./SendBlastDialog"

export type EventOverviewCardProps = {
  event: Event
  /** Null when the sign-ups couldn't be loaded. */
  registrations: EventRegistration[] | null
  /** Attendance can only be recorded once the event has started. */
  started: boolean
  /** The time the page was rendered, for the View Event status chip. */
  now: number
  /** The event's roles with how many hold each; empty (the default) when it has none. */
  roles?: EventRoleSummary[]
  /** The blast history, newest first; null when it couldn't be loaded. */
  blasts?: EventBlast[] | null
  /** Whether an email provider is set up; without one, Send Blast says it only saves. */
  emailConfigured?: boolean
}

const NO_ROLES: EventRoleSummary[] = []
const NO_BLASTS: EventBlast[] = []

const nameOf = nameOfRegistration
const emailOf = (registration: EventRegistration) => registration.volunteer?.user?.email ?? "—"
// Long addresses may wrap, so the table fits its card and the row menu stays in view.
const emailCell = ({ row }: { row: { original: EventRegistration } }) => (
  <span className="whitespace-normal wrap-anywhere">{emailOf(row.original)}</span>
)

type SignUpFilter = Enums<"registration_status">
const SIGN_UP_FILTERS: RosterFilterOption<SignUpFilter>[] = [
  { value: "registered", label: "Registered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "rejected", label: "Rejected" },
]

type AttendanceFilter = "unrecorded" | AttendanceStatus
const ATTENDANCE_FILTERS: RosterFilterOption<AttendanceFilter>[] = [
  { value: "unrecorded", label: "Not recorded" },
  { value: "attended", label: "Attended" },
  { value: "no_show", label: "No Show" },
]

type Tab = "volunteers" | "pending" | "attendance" | "blasts"

function attendanceFilterOf(registration: EventRegistration): AttendanceFilter {
  return registration.attendance_status === "attended" || registration.attendance_status === "no_show"
    ? registration.attendance_status
    : "unrecorded"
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
 * iteration: `1495:113659` Volunteers, `1551:30585` Pending Review,
 * `1587:39646` Attendance, `1588:5061` Blasts): View Event, Export and Edit
 * Event; sign-ups against capacity and the queue waiting for staff; the
 * roster with roles, a details dialog, a row menu, Send Blast and Add
 * Volunteer; the review queue; attendance as a status menu with editable
 * hours per row; and the blast history. Marking someone attended is what
 * gives them hours (the event's length unless staff set them), so attendance
 * opens once the event has started and never for a cancelled sign-up (the
 * server refuses both).
 */
export function EventOverviewCard({
  event,
  registrations,
  started,
  now,
  roles = NO_ROLES,
  blasts = NO_BLASTS,
  emailConfigured = false,
}: EventOverviewCardProps) {
  const router = useRouter()
  const hoursHintId = useId()
  const [tab, setTab] = useState<Tab>("volunteers")
  const [error, setError] = useState<string | null>(null)
  const [details, setDetails] = useState<EventRegistration | null>(null)
  const [cancelling, setCancelling] = useState<EventRegistration | null>(null)
  const [signUpFilter, setSignUpFilter] = useState<SignUpFilter[]>(["registered"])
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceFilter[]>(ATTENDANCE_FILTERS.map((f) => f.value))
  const [bulkSaving, startBulk] = useTransition()

  const active = useMemo(() => (registrations ?? []).filter((r) => r.status === "registered"), [registrations])
  // The event's pending_count; the rows themselves win if the two reads disagree, so a
  // waiting sign-up is never left without a tab to show it.
  const waitingCount = useMemo(
    () =>
      Math.max(event.pending_count ?? 0, (registrations ?? []).filter((r) => r.status === "pending").length),
    [event.pending_count, registrations]
  )
  const showQueue = hasReviewQueue(event, waitingCount)
  const queue = reviewQueueLabel(event)

  // With the queue tab shown, waiting and rejected sign-ups live there; without it, a
  // rejected sign-up (approval since turned off) is still one Filters option away.
  const signUpOptions = useMemo(
    () =>
      SIGN_UP_FILTERS.filter(
        (option) => option.value !== "rejected" || (!showQueue && registrations?.some((r) => r.status === "rejected"))
      ),
    [registrations, showQueue]
  )
  const signUps = useMemo(
    () => (registrations ?? []).filter((r) => r.status !== "pending" && signUpFilter.includes(r.status)),
    [registrations, signUpFilter]
  )
  const attendees = useMemo(
    () => active.filter((r) => attendanceFilter.includes(attendanceFilterOf(r))),
    [active, attendanceFilter]
  )
  const roleNames = useMemo(() => new Map(roles.map((role) => [role.id, role.name])), [roles])
  const roleNameOf = useMemo(
    () => (registration: EventRegistration) =>
      registration.role_id ? (roleNames.get(registration.role_id) ?? null) : null,
    [roleNames]
  )

  const eventHours = eventLengthHours(event)
  const creditedTotal = active.reduce(
    (total, r) =>
      total +
      creditedHours({ hours: r.hours, attendance_status: r.attendance_status, starts_at: event.starts_at, ends_at: event.ends_at }),
    0
  )

  const volunteerColumns = useMemo<DataTableColumnDef<EventRegistration>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: nameOf,
        cell: ({ row }) => (
          <span className="flex flex-wrap items-center gap-2 whitespace-normal">
            {/* The row opens the details too; this is its keyboard and screen-reader way in. */}
            <button
              type="button"
              onClick={() => setDetails(row.original)}
              className="rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {nameOf(row.original)}
            </button>
            {row.original.status !== "registered" && (
              <RegistrationStatusChip registration={row.original} requiresApproval={event.requires_approval} />
            )}
          </span>
        ),
      },
      { id: "email", header: "Email", accessorFn: emailOf, cell: emailCell },
      ...(roles.length > 0
        ? [
            {
              id: "role",
              header: "Role",
              accessorFn: (r: EventRegistration) => roleNameOf(r) ?? "No role",
              cell: ({ row }: { row: { original: EventRegistration } }) => (
                // The menu renders in a portal, but its clicks still bubble to the row in React.
                <div onClick={(clickEvent) => clickEvent.stopPropagation()}>
                  <RoleSelect
                    registrationId={row.original.id}
                    volunteerName={nameOf(row.original)}
                    roleId={row.original.role_id}
                    roles={roles}
                    disabled={row.original.status !== "registered"}
                    onError={setError}
                  />
                </div>
              ),
            } satisfies DataTableColumnDef<EventRegistration>,
          ]
        : []),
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
    [event, roles, roleNameOf]
  )

  const attendanceColumns = useMemo<DataTableColumnDef<EventRegistration>[]>(
    () => [
      { id: "name", header: "Name", accessorFn: nameOf },
      { id: "email", header: "Email", accessorFn: emailOf, cell: emailCell },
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
        // Editable for anyone marked attended: blank means the event's length. Nobody else has hours.
        id: "hours",
        header: "Hours",
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) =>
          row.original.attendance_status === "attended" ? (
            <HoursField
              registrationId={row.original.id}
              volunteerName={nameOf(row.original)}
              hours={row.original.hours}
              eventHours={eventHours}
              describedBy={hoursHintId}
              onError={setError}
            />
          ) : (
            <span className="text-muted-foreground">
              <span aria-hidden>—</span>
              <span className="sr-only">None</span>
            </span>
          ),
      },
    ],
    [eventHours, hoursHintId, started]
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
  const waitingNote =
    showQueue && waitingCount > 0
      ? ` ${waitingCount} ${waitingCount === 1 ? "is" : "are"} waiting in Pending Review.`
      : ""
  const nobody =
    event.status === "draft"
      ? "Volunteers can sign up once the event is published."
      : waitingNote
        ? `No one is registered yet.${waitingNote}`
        : "No one has signed up yet."
  // Only a published event takes sign-ups; drafts are hidden, cancelled and completed are final.
  const addVolunteer = event.status === "published" && <AddVolunteerButton eventId={event.id} eventTitle={event.title} />
  const roster = registrations ?? []
  const sendBlast = (variant: "default" | "outline") => (
    <SendBlastButton event={event} registrations={roster} emailConfigured={emailConfigured} variant={variant} />
  )
  const rosterToolbar = (
    <>
      {sendBlast("outline")}
      {addVolunteer}
    </>
  )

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
            onClick={() =>
              registrations && downloadCsv(rosterFileName(event.title), rosterCsv(registrations, { event, roles }))
            }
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
          <div className="flex flex-wrap gap-2">
            <MetricCard label="Volunteers registered" value={count} className="w-full sm:w-53" />
            {showQueue && <MetricCard label={queue} value={waitingCount} className="w-full sm:w-53" />}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="gap-4">
            <TabsList variant="line" className="max-w-full overflow-x-auto">
              <TabsTrigger value="volunteers">Volunteers</TabsTrigger>
              {showQueue && (
                // Figma "number-status": how many are left to review, spoken in words instead.
                <TabsTrigger value="pending" aria-label={`Pending Review (${waitingCount} waiting)`}>
                  Pending Review
                  <CountBadge count={waitingCount} selected={tab === "pending"} />
                </TabsTrigger>
              )}
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
              <TabsTrigger value="blasts">Blasts</TabsTrigger>
            </TabsList>

            <TabsContent value="volunteers">
              {registrations.every((r) => r.status === "pending") ? (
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
                  toolbar={rosterToolbar}
                  onRowClick={setDetails}
                  rowSelection={{
                    getRowId: (r) => r.id,
                    getRowLabel: nameOf,
                    bulkActions: (selected) => (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => downloadCsv(rosterFileName(event.title), rosterCsv(selected, { event, roles }))}
                      >
                        <DownloadIcon aria-hidden data-icon="inline-start" />
                        Export selected
                      </Button>
                    ),
                  }}
                />
              )}
            </TabsContent>

            {showQueue && (
              <TabsContent value="pending">
                <PendingReviewTab
                  event={event}
                  registrations={registrations}
                  roles={roles}
                  toolbar={rosterToolbar}
                  onError={setError}
                />
              </TabsContent>
            )}

            <TabsContent value="attendance" className="flex flex-col gap-4">
              {active.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-body-sm text-muted-foreground">{nobody}</p>
                  {addVolunteer}
                </div>
              ) : (
                <>
                  {started ? (
                    <div className="flex flex-col gap-1">
                      <p className="text-body-sm">
                        <span className="font-medium tabular-nums">{formatHours(creditedTotal)}</span> volunteer{" "}
                        {creditedTotal === 1 ? "hour" : "hours"} credited
                      </p>
                      <p id={hoursHintId} className="text-caption-sm text-muted-foreground">
                        Everyone marked attended gets the event&apos;s length ({formatHours(eventHours)}{" "}
                        {eventHours === 1 ? "hour" : "hours"}) unless you change their hours. Leave a field blank to go
                        back to it.
                      </p>
                    </div>
                  ) : (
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
                    toolbar={rosterToolbar}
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

            <TabsContent value="blasts">
              <BlastsTab event={event} blasts={blasts} sendButton={sendBlast("default")} />
            </TabsContent>
          </Tabs>

          {details && (
            <RegistrationDetailsDialog
              registration={details}
              onClose={() => setDetails(null)}
              requiresApproval={event.requires_approval}
              roleName={roles.length > 0 ? roleNameOf(details) : undefined}
            />
          )}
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
