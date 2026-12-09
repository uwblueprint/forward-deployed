"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, useState, useTransition } from "react"

import { DataTable, type DataTableColumnDef } from "@/components/common/data-table"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { formatDate, fullName } from "@/lib/format"

import { setAttendanceAction } from "../api/actions"
import type { AttendanceStatus, EventRegistration } from "../api/eventRegistrations"
import { attendanceErrorMessage } from "./eventErrorMessages"

export type EventSignupsProps = {
  registrations: EventRegistration[]
  /** Attendance can only be recorded once the event has started. */
  started: boolean
}

const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { attended: "Attended", no_show: "No-show" }
const ATTENDANCE_OPTIONS: AttendanceStatus[] = ["attended", "no_show"]

const nameOf = (registration: EventRegistration) => fullName(registration.volunteer?.user) || "—"

function attendanceText(registration: EventRegistration): string {
  if (registration.status === "cancelled") return "—"
  // The column is plain text in the generated types; the database only allows these two.
  const label = ATTENDANCE_LABEL[registration.attendance_status as AttendanceStatus]
  return label ?? "Not recorded"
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
  const name = nameOf(registration)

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
    <span role="group" aria-label={`Attendance for ${name}`} className="flex gap-1.5">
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

/**
 * Who signed up for an event, with attendance. Marking someone attended is
 * what gives them hours, so the buttons only appear once the event has
 * started and never for a cancelled sign-up (the server refuses both).
 */
export function EventSignups({ registrations, started }: EventSignupsProps) {
  const [error, setError] = useState<string | null>(null)

  const columns = useMemo<DataTableColumnDef<EventRegistration>[]>(
    () => [
      {
        id: "name",
        header: "Volunteer",
        accessorFn: nameOf,
        cell: ({ row, getValue }) =>
          row.original.volunteer ? (
            <Link
              href={`/admin/volunteers/${row.original.volunteer.id}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {getValue<string>()}
            </Link>
          ) : (
            getValue<string>()
          ),
      },
      {
        id: "email",
        header: "Email",
        accessorFn: (registration) => registration.volunteer?.user?.email ?? "—",
        cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span>,
      },
      {
        // ISO strings sort chronologically; the cell shows a readable date.
        id: "signedUp",
        header: "Signed up",
        accessorKey: "created_at",
        cell: ({ getValue }) => formatDate(getValue<string>()),
      },
      {
        id: "signup",
        header: "Sign-up",
        accessorFn: (registration) => (registration.status === "cancelled" ? "Cancelled" : "Registered"),
      },
      {
        id: "attendance",
        header: "Attendance",
        accessorFn: attendanceText,
        cell: ({ row, getValue }) =>
          started && row.original.status === "registered" ? (
            <AttendanceButtons registration={row.original} onError={setError} />
          ) : (
            <span className="text-muted-foreground">{getValue<string>()}</span>
          ),
      },
    ],
    [started]
  )

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <DataTable
        data={registrations}
        columns={columns}
        initialSorting={[{ id: "signedUp", desc: false }]}
        searchPlaceholder="Search volunteers..."
        itemNoun="sign-ups"
      />
    </div>
  )
}
