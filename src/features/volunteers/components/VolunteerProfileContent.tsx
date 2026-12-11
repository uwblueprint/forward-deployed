"use client"

import type { ReactNode } from "react"

import { ApplicantDocuments, type ApplicantSignedWaiver, type NoteThreadProps } from "@/components/common/applicant"
import { AvailabilityGrid } from "@/components/common/availability-grid"
import {
  DetailList,
  DetailRow,
  DetailSection,
  DetailSections,
  InitialsAvatar,
  TagList,
  VolunteerStatusChip,
} from "@/components/common/data-display"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { VolunteerAvailabilitySlot } from "@/lib/adapters"
import { formatCalendarDate, formatDate, fullName } from "@/lib/format"
import type { Tables } from "@/lib/supabase/database.types"
import { cn } from "@/lib/utils"

import { addVolunteerApplicationNoteAction, deleteVolunteerApplicationNoteAction } from "../api/actions"
import type { VolunteerDetails, VolunteerLatestApplication as LatestApplication } from "../api/volunteerDetails"
import { hoursText } from "./VolunteerEventHistory"
import { VolunteerLatestApplication } from "./VolunteerLatestApplication"

export type VolunteerProfileContentProps = {
  volunteer: Pick<Tables<"volunteers">, "id" | "phone" | "location" | "status" | "skills" | "date_of_birth"> & {
    availability: VolunteerAvailabilitySlot[]
  }
  user: Pick<Tables<"users">, "first_name" | "last_name" | "email"> | null
  /** Undefined while it loads; null when they haven't applied. */
  application: LatestApplication | null | undefined
  /** Set when the application couldn't be loaded. */
  applicationError?: string | null
  /** The start of the latest event they attended: null for never, undefined while it loads. */
  lastActive?: string | null
  /** Total credited hours (src/lib/hours.ts); undefined while they load. */
  hours?: number
  /** Their signed waivers, newest first; undefined while they load. */
  signedWaivers?: ApplicantSignedWaiver[]
  /** The latest application's internal notes; left out when the viewer can't see them. */
  notes?: Omit<NoteThreadProps, "className">
  /** The name is the page title on the full page, a section heading in the flyout. */
  headingLevel?: 1 | 2
  /** Buttons beside the name, e.g. Rename and Edit. */
  actions?: ReactNode
  /** Replaces the name row, e.g. with a rename form. */
  header?: ReactNode
  /** More Basic Information rows, at the end. */
  moreBasicRows?: ReactNode
  /** More sections at the end of the Profile tab. */
  moreSections?: ReactNode
  /** Replaces the Profile tab's sections, e.g. with an edit form. */
  profileOverride?: ReactNode
}

/** The latest application's note thread, for staff who may manage notes. */
export function notesOf(details: VolunteerDetails | undefined): VolunteerProfileContentProps["notes"] {
  const application = details?.latestApplication
  if (!details?.canManageNotes || !application) return undefined
  return {
    entries: details.notes,
    onAdd: (body) => addVolunteerApplicationNoteAction(application.id, body),
    onDelete: deleteVolunteerApplicationNoteAction,
  }
}

/** Shown in a row while its value loads. */
function Loading() {
  return <Skeleton className="h-4 w-24" />
}

/**
 * One volunteer, as Figma "Volunteer Directory / Profile" draws it in the
 * flyout and on the full page: the name, then a Profile tab (basic
 * information, skills, documents, availability) and an Application tab (the
 * latest application's answers and, for admins, its internal notes).
 */
export function VolunteerProfileContent({
  volunteer,
  user,
  application,
  applicationError = null,
  lastActive,
  hours,
  signedWaivers,
  notes,
  headingLevel = 2,
  actions,
  header,
  moreBasicRows,
  moreSections,
  profileOverride,
}: VolunteerProfileContentProps) {
  const name = fullName(user) || "Unnamed volunteer"
  const Heading = headingLevel === 1 ? "h1" : "h2"
  // Last Active, hours and documents arrive with the application.
  const loading = !applicationError && application === undefined

  return (
    <div className="flex flex-col gap-4">
      {header ?? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <InitialsAvatar name={name} size="lg" />
            <Heading className={cn("wrap-anywhere", headingLevel === 1 ? "text-header-lg" : "text-header-md")}>
              {name}
            </Heading>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}

      <Tabs defaultValue="profile" className="gap-6">
        {/* Pulled left so the first tab's label lines up with the sections below. */}
        <TabsList variant="line" aria-label="Volunteer details" className="-ml-4">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="application">Application</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          {profileOverride ?? (
            <DetailSections>
              {/* Figma rules off the first three sections as one block. */}
              <div className="flex flex-col gap-6">
                <DetailSection title="Basic Information">
                  <DetailList>
                    <DetailRow label="Email">{user?.email}</DetailRow>
                    <DetailRow label="Phone">{volunteer.phone}</DetailRow>
                    <DetailRow label="Location">{volunteer.location}</DetailRow>
                    <DetailRow label="Last Active">
                      {lastActive === undefined
                        ? loading && <Loading />
                        : lastActive === null
                          ? "Never"
                          : formatDate(lastActive)}
                    </DetailRow>
                    <DetailRow label="Status">
                      <VolunteerStatusChip status={volunteer.status} />
                    </DetailRow>
                    <DetailRow label="Date of birth">
                      {formatCalendarDate(volunteer.date_of_birth)}
                    </DetailRow>
                    <DetailRow label="Total hours">
                      {hours === undefined ? loading && <Loading /> : hoursText(hours)}
                    </DetailRow>
                    {moreBasicRows}
                  </DetailList>
                </DetailSection>

                <DetailSection title="Skills and interests">
                  <TagList items={volunteer.skills} empty="None listed." />
                </DetailSection>

                <DetailSection title="Documents">
                  <ApplicantDocuments
                    error={applicationError ? "Couldn't load documents." : null}
                    resume={
                      application === undefined
                        ? undefined
                        : application?.hasResume
                          ? { href: `/admin/applications/${application.id}/resume`, file: application.resumeFile }
                          : null
                    }
                    waivers={signedWaivers}
                    waiverHref={(waiver) => `/admin/volunteers/${volunteer.id}/waivers/${waiver.id}`}
                  />
                </DetailSection>
              </div>

              <DetailSection title="Availability">
                <AvailabilityGrid value={volunteer.availability} legend />
              </DetailSection>

              {moreSections}
            </DetailSections>
          )}
        </TabsContent>

        <TabsContent value="application">
          <VolunteerLatestApplication application={application} error={applicationError} notes={notes} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
