"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckIcon, DownloadIcon, PencilIcon, XIcon } from "lucide-react"
import { useMemo, useState, useTransition } from "react"

import { InitialsAvatar, StatusChip, type StatusTone } from "@/components/common/data-display"
import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { MetricCard } from "@/components/common/metrics"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Event } from "@/lib/adapters/types"
import { formatDate, fullName } from "@/lib/format"

import { setAttendanceAction } from "../api/actions"
import type { AttendanceStatus, EventRegistration } from "../api/eventRegistrations"
import { registrationStatusLabel, rosterCsv, rosterFileName } from "../utils/rosterCsv"
import { attendanceErrorMessage } from "./eventErrorMessages"

export type EventOverviewCardProps = {
  event: Pick<Event, "id" | "title" | "status" | "capacity">
  /** Null when the sign-ups couldn't be loaded. */
  registrations: EventRegistration[] | null
  /** Attendance can only be recorded once the event has started. */
  started: boolean
}

const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { attended: "Attended", no_show: "No Show" }
const ATTENDANCE_OPTIONS: AttendanceStatus[] = ["attended", "no_show"]

const STATUS_CHIP: Record<string, { tone: StatusTone; icon?: typeof CheckIcon }> = {
  Registered: { tone: "info" },
  Attended: { tone: "success", icon: CheckIcon },
  "No Show": { tone: "danger", icon: XIcon },
  Cancelled: { tone: "neutral" },
}

const nameOf = (registration: EventRegistration) => fullName(registration.volunteer?.user) || "—"
const emailOf = (registration: EventRegistration) => registration.volunteer?.user?.email ?? "—"

function RegistrationStatusChip({ registration }: { registration: EventRegistration }) {
  const label = registrationStatusLabel(registration)
  return (
    <StatusChip tone={STATUS_CHIP[label].tone} icon={STATUS_CHIP[label].icon}>
      {label}
    </StatusChip>
  )
}

function VolunteerName({ registration }: { registration: EventRegistration }) {
  const name = nameOf(registration)
  return (
    <span className="flex items-center gap-2">
      <InitialsAvatar name={name === "—" ? "" : name} />
      {registration.volunteer ? (
        <Link
          href={`/admin/volunteers/${registration.volunteer.id}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      ) : (
        name
      )}
    </span>
  )
}

function AttendanceButtons({
  registration,
  onError,
}: {
  registration: EventRegistration
  onError: (message: string | null) => void
}) {
  const router = useRouter()
  const [saving, startSaving] = useTransition()

  function record(attendance: AttendanceStatus) {
    onError(null)
    startSaving(async () => {
      const result = await setAttendanceAction(registration.id, attendance)
      if (!result.ok) onError(attendanceErrorMessage(result.error))
      // Also after a failure: the row may have changed under us.
      router.refresh()
    })
  }

  return (
    <span role="group" aria-label={`Attendance for ${nameOf(registration)}`} className="flex gap-1.5">
      {ATTENDANCE_OPTIONS.map((option) => {
        const current = registration.attendance_status === option
        return (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={current ? "default" : "outline"}
            aria-pressed={current}
            disabled={saving || current}
            // A pressed button stays readable; only its click is off.
            className="disabled:aria-pressed:opacity-100"
            onClick={() => record(option)}
          >
            {ATTENDANCE_LABEL[option]}
          </Button>
        )
      })}
    </span>
  )
}

const NAME_COLUMN: DataTableColumnDef<EventRegistration> = {
  id: "name",
  header: "Name",
  accessorFn: nameOf,
  cell: ({ row }) => <VolunteerName registration={row.original} />,
}

const EMAIL_COLUMN: DataTableColumnDef<EventRegistration> = {
  id: "email",
  header: "Email",
  accessorFn: emailOf,
  cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span>,
}

const STATUS_COLUMN: DataTableColumnDef<EventRegistration> = {
  id: "status",
  header: "Status",
  accessorFn: registrationStatusLabel,
  cell: ({ row }) => <RegistrationStatusChip registration={row.original} />,
}

const VOLUNTEER_COLUMNS: DataTableColumnDef<EventRegistration>[] = [
  NAME_COLUMN,
  EMAIL_COLUMN,
  {
    // ISO strings sort chronologically; the cell shows a readable date.
    id: "signedUp",
    header: "Date",
    accessorKey: "created_at",
    cell: ({ getValue }) => formatDate(getValue<string>()),
  },
  STATUS_COLUMN,
]

function download(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

/**
 * The right-hand card of the Manage Event page (Figma "Event Management"):
 * sign-up count, the roster, and attendance. Marking someone attended is what
 * gives them hours, so those buttons only appear once the event has started
 * and never for a cancelled sign-up (the server refuses both).
 */
export function EventOverviewCard({ event, registrations, started }: EventOverviewCardProps) {
  const [error, setError] = useState<string | null>(null)

  const active = useMemo(() => (registrations ?? []).filter((r) => r.status === "registered"), [registrations])

  const attendanceColumns = useMemo<DataTableColumnDef<EventRegistration>[]>(
    () => [
      NAME_COLUMN,
      EMAIL_COLUMN,
      STATUS_COLUMN,
      {
        id: "record",
        header: "Record",
        enableSorting: false,
        enableGlobalFilter: false,
        cell: ({ row }) => <AttendanceButtons registration={row.original} onError={setError} />,
      },
    ],
    []
  )

  const count = event.capacity == null ? String(active.length) : `${active.length}/${event.capacity}`
  const nobody =
    event.status === "draft" ? "Volunteers can sign up once the event is published." : "No one has signed up yet."

  return (
    <section
      aria-labelledby="event-overview"
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 md:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="event-overview" className="text-header-sm">
          Event overview
        </h2>
        <div className="flex flex-wrap items-center gap-2">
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
          <MetricCard label="Volunteers registered" value={count} className="w-full sm:w-[242px]" />

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Tabs defaultValue="volunteers" className="gap-4">
            <TabsList variant="line">
              <TabsTrigger value="volunteers" className="px-2 after:bg-primary">
                Volunteers
              </TabsTrigger>
              <TabsTrigger value="attendance" className="px-2 after:bg-primary">
                Attendance
              </TabsTrigger>
            </TabsList>

            <TabsContent value="volunteers">
              {registrations.length === 0 ? (
                <p className="text-body-sm text-muted-foreground">{nobody}</p>
              ) : (
                <DataTable
                  data={registrations}
                  columns={VOLUNTEER_COLUMNS}
                  initialSorting={[{ id: "signedUp", desc: false }]}
                  searchPlaceholder="Search volunteers..."
                  itemNoun="sign-ups"
                />
              )}
            </TabsContent>

            <TabsContent value="attendance">
              {active.length === 0 ? (
                <p className="text-body-sm text-muted-foreground">{nobody}</p>
              ) : !started ? (
                <p className="text-body-sm text-muted-foreground">Attendance can be recorded once the event starts.</p>
              ) : (
                <DataTable
                  data={active}
                  columns={attendanceColumns}
                  initialSorting={[{ id: "name", desc: false }]}
                  searchPlaceholder="Search volunteers..."
                  itemNoun="volunteers"
                />
              )}
            </TabsContent>
          </Tabs>
        </>
      ) : (
        <p role="alert" className="text-body-sm text-destructive">
          Couldn&apos;t load sign-ups. Refresh the page to try again.
        </p>
      )}
    </section>
  )
}
