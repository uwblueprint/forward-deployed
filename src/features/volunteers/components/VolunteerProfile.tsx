"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import {
  Breadcrumbs,
  DetailList,
  DetailRow,
  DetailSection,
  DetailSections,
  InitialsAvatar,
  PageHeader,
  TagList,
  VolunteerStatusChip,
  type BreadcrumbItem,
} from "@/components/common/data-display"
import { Button, buttonVariants } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import type { VolunteerDetails } from "../api/volunteerDetails"
import { SHIFTS, WEEKDAYS } from "../schemas/volunteerSchema"
import { UserNameForm } from "./UserNameForm"
import { VolunteerProfileForm, type VolunteerProfileFormValues } from "./VolunteerProfileForm"

export type VolunteerProfileProps = {
  details: VolunteerDetails
  /** Admins rename anyone in their organization; managers can't. */
  canRename: boolean
}

// A fixed zone and locale so server and client render the same text. The
// organization is in Waterloo; change this if a deployment serves elsewhere.
const TIME_ZONE = "America/Toronto"
const dateFormat = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: TIME_ZONE })
const hoursFormat = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 1 })

const BREADCRUMBS: BreadcrumbItem[] = [{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Profile" }]
const REGISTRATION_LABEL = { registered: "Registered", cancelled: "Cancelled" } as const
const ATTENDANCE_LABEL = { attended: "Attended", no_show: "No-show" } as const

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function formatDate(iso: string) {
  return dateFormat.format(new Date(iso))
}

function formValues({ volunteer }: VolunteerDetails): VolunteerProfileFormValues {
  const shift = SHIFTS.find((value) => value === volunteer.shift_preference)
  return {
    phone: volunteer.phone ?? "",
    location: volunteer.location ?? "",
    weekdays: WEEKDAYS.filter((day) => volunteer.availability_days.includes(day)),
    shiftPreference: shift ?? "",
    skills: volunteer.skills,
    emergencyContactName: volunteer.emergency_contact_name ?? "",
    emergencyContactPhone: volunteer.emergency_contact_phone ?? "",
    emergencyContactRelationship: volunteer.emergency_contact_relationship ?? "",
  }
}

/** Staff view of one volunteer: profile, latest application, and event history. */
export function VolunteerProfile({ details, canRename }: VolunteerProfileProps) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const { volunteer, user, latestApplication, events, eventsAttended, hours } = details
  const name = [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Unnamed volunteer"

  const [refreshing, startRefresh] = useTransition()

  // Edit and Rename stay disabled until the saved values arrive, so a form
  // reopened straight away can't start from the old ones and write them back.
  function saved(close: () => void) {
    close()
    startRefresh(() => router.refresh())
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {renaming && user ? (
        <div className="flex flex-col gap-4">
          <Breadcrumbs items={BREADCRUMBS} />
          <UserNameForm
            userId={user.id}
            initialValues={{ firstName: user.first_name ?? "", lastName: user.last_name ?? "" }}
            onSaved={() => saved(() => setRenaming(false))}
            onCancel={() => setRenaming(false)}
          />
        </div>
      ) : (
        <PageHeader
          breadcrumbs={BREADCRUMBS}
          leading={<InitialsAvatar name={name} size="lg" />}
          title={name}
          badge={<VolunteerStatusChip status={volunteer.status} />}
          description={user?.email ?? "No email on file"}
          actions={
            <>
              {canRename && user && (
                <Button variant="outline" size="sm" disabled={refreshing} onClick={() => setRenaming(true)}>
                  Rename
                </Button>
              )}
              {!editing && (
                <Button variant="outline" size="sm" disabled={refreshing} onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
            </>
          }
        />
      )}

      <DetailSections>
        {editing ? (
          <DetailSection title="Profile">
            <VolunteerProfileForm
              volunteerId={volunteer.id}
              initialValues={formValues(details)}
              skillOptions={details.skillOptions}
              onSaved={() => saved(() => setEditing(false))}
              onCancel={() => setEditing(false)}
            />
          </DetailSection>
        ) : (
          <>
            <DetailSection title="Basic information">
              <DetailList>
                <DetailRow label="Phone">{volunteer.phone}</DetailRow>
                <DetailRow label="Location">{volunteer.location}</DetailRow>
                <DetailRow label="Emergency contact">
                  {[
                    volunteer.emergency_contact_name,
                    volunteer.emergency_contact_relationship && `(${volunteer.emergency_contact_relationship})`,
                    volunteer.emergency_contact_phone && `· ${volunteer.emergency_contact_phone}`,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </DetailRow>
                <DetailRow label="Joined">{formatDate(volunteer.created_at)}</DetailRow>
              </DetailList>
            </DetailSection>

            <DetailSection title="Skills and interests">
              <TagList items={volunteer.skills} empty="None listed." />
            </DetailSection>

            <DetailSection title="Availability">
              <DetailList>
                <DetailRow label="Days">
                  {WEEKDAYS.filter((day) => volunteer.availability_days.includes(day))
                    .map((day) => capitalize(day.slice(0, 3)))
                    .join(", ")}
                </DetailRow>
                <DetailRow label="Shift">{volunteer.shift_preference && capitalize(volunteer.shift_preference)}</DetailRow>
              </DetailList>
            </DetailSection>
          </>
        )}

        <DetailSection
          title="Latest application"
          action={
            latestApplication && (
              <Link
                href={`/admin/applications/${latestApplication.id}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Open application
              </Link>
            )
          }
        >
          {latestApplication ? (
            <DetailList>
              <DetailRow label="Status">
                <VolunteerStatusChip status={latestApplication.status} />
              </DetailRow>
              <DetailRow label="Submitted">{formatDate(latestApplication.submittedAt)}</DetailRow>
              <DetailRow label="Reviewed">
                {latestApplication.reviewedAt && formatDate(latestApplication.reviewedAt)}
              </DetailRow>
              {latestApplication.applicantMessage && (
                <DetailRow label="Message to the volunteer">{latestApplication.applicantMessage}</DetailRow>
              )}
            </DetailList>
          ) : (
            <p className="text-body-sm text-muted-foreground">No application yet.</p>
          )}
        </DetailSection>

        <DetailSection
          title="Event history"
          description={
            <>
              {eventsAttended} {eventsAttended === 1 ? "event" : "events"} attended · {hoursFormat.format(hours)}{" "}
              {hoursFormat.format(hours) === "1" ? "hour" : "hours"}
            </>
          }
        >
          {events.length === 0 ? (
            <p className="text-body-sm text-muted-foreground">No event signups yet.</p>
          ) : (
            <div className="overflow-hidden rounded-lg border bg-background">
              <Table>
                <TableHeader className="bg-muted/60">
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Signup</TableHead>
                    <TableHead>Attendance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((item) => (
                    <TableRow key={item.registrationId}>
                      <TableCell>
                        {item.event.title}
                        {item.event.status === "cancelled" && (
                          <span className="text-muted-foreground"> (event cancelled)</span>
                        )}
                      </TableCell>
                      <TableCell>{formatDate(item.event.starts_at)}</TableCell>
                      <TableCell>{REGISTRATION_LABEL[item.registrationStatus]}</TableCell>
                      <TableCell>{item.attendance ? ATTENDANCE_LABEL[item.attendance] : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DetailSection>
      </DetailSections>
    </div>
  )
}
