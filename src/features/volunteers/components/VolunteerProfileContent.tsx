"use client"

import type { ReactNode } from "react"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import {
  DetailList,
  DetailRow,
  DetailSection,
  DetailSections,
  DocumentLink,
  InitialsAvatar,
  TagList,
  VolunteerStatusChip,
} from "@/components/common/data-display"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { VolunteerAvailabilitySlot } from "@/lib/adapters"
import { fullName } from "@/lib/format"
import type { Tables } from "@/lib/supabase/database.types"
import { cn } from "@/lib/utils"

import type { VolunteerLatestApplication as LatestApplication } from "../api/volunteerDetails"
import { VolunteerLatestApplication } from "./VolunteerLatestApplication"

export type VolunteerProfileContentProps = {
  volunteer: Pick<Tables<"volunteers">, "phone" | "location" | "status" | "skills"> & {
    availability: VolunteerAvailabilitySlot[]
  }
  user: Pick<Tables<"users">, "first_name" | "last_name" | "email"> | null
  /** Undefined while it loads; null when they haven't applied. */
  application: LatestApplication | null | undefined
  /** Set when the application couldn't be loaded. */
  applicationError?: string | null
  /** The name is the page title on the full page, a section heading in the flyout. */
  headingLevel?: 1 | 2
  /** Buttons beside the name, e.g. Rename and Edit. */
  actions?: ReactNode
  /** Replaces the name row, e.g. with a rename form. */
  header?: ReactNode
  /** More Basic Information rows, after Status. */
  moreBasicRows?: ReactNode
  /** More sections at the end of the Profile tab. */
  moreSections?: ReactNode
  /** Replaces the Profile tab's sections, e.g. with an edit form. */
  profileOverride?: ReactNode
}

/**
 * One volunteer, as Figma "Volunteer Directory / Profile" draws it in the
 * flyout and on the full page: the name, then a Profile tab (basic
 * information, skills, documents, availability) and an Application tab (the
 * latest application's answers). "Last Active" is left out: nothing records it.
 */
export function VolunteerProfileContent({
  volunteer,
  user,
  application,
  applicationError = null,
  headingLevel = 2,
  actions,
  header,
  moreBasicRows,
  moreSections,
  profileOverride,
}: VolunteerProfileContentProps) {
  const name = fullName(user) || "Unnamed volunteer"
  const Heading = headingLevel === 1 ? "h1" : "h2"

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
                    <DetailRow label="Status">
                      <VolunteerStatusChip status={volunteer.status} />
                    </DetailRow>
                    {moreBasicRows}
                  </DetailList>
                </DetailSection>

                <DetailSection title="Skills and interests">
                  <TagList items={volunteer.skills} empty="None listed." />
                </DetailSection>

                <DetailSection title="Documents">
                  <div className="flex flex-col gap-2">
                    <h3 className="text-body-sm text-muted-foreground">Resume</h3>
                    {applicationError ? (
                      <p className="text-body-sm text-muted-foreground">Couldn&apos;t load documents.</p>
                    ) : application === undefined ? (
                      <Skeleton className="h-12 w-full max-w-61" />
                    ) : application?.hasResume ? (
                      <DocumentLink href={`/admin/applications/${application.id}/resume`} name="View resume" detail="PDF" />
                    ) : (
                      <p className="text-body-sm text-muted-foreground">No resume yet.</p>
                    )}
                  </div>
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
          <VolunteerLatestApplication application={application} error={applicationError} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
