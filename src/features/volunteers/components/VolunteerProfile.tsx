"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { AvailabilityGrid } from "@/components/common/availability-grid"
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
import { Button } from "@/components/ui/button"
import { formatDate, fullName } from "@/lib/format"

import type { VolunteerDetails } from "../api/volunteerDetails"
import { UserNameForm } from "./UserNameForm"
import { VolunteerEventHistory } from "./VolunteerEventHistory"
import { VolunteerLatestApplication } from "./VolunteerLatestApplication"
import { VolunteerProfileForm, type VolunteerProfileFormValues } from "./VolunteerProfileForm"

export type VolunteerProfileProps = {
  details: VolunteerDetails
  /** Admins rename anyone in their organization; managers can't. */
  canRename: boolean
}

const BREADCRUMBS: BreadcrumbItem[] = [{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Profile" }]

function formValues({ volunteer }: VolunteerDetails): VolunteerProfileFormValues {
  return {
    phone: volunteer.phone ?? "",
    location: volunteer.location ?? "",
    availability: volunteer.availability,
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
  const name = fullName(user) || "Unnamed volunteer"
  // Someone joins the organization when their application is approved, not when they sign up.
  const joinedAt =
    volunteer.status === "approved" && latestApplication?.status === "approved" ? latestApplication.reviewedAt : null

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
                {joinedAt && <DetailRow label="Joined">{formatDate(joinedAt)}</DetailRow>}
                <DetailRow label="Signed up">{formatDate(volunteer.created_at)}</DetailRow>
              </DetailList>
            </DetailSection>

            <DetailSection title="Skills and interests">
              <TagList items={volunteer.skills} empty="None listed." />
            </DetailSection>

            <DetailSection title="Availability">
              <AvailabilityGrid value={volunteer.availability} />
            </DetailSection>
          </>
        )}

        <VolunteerLatestApplication application={latestApplication} />

        <VolunteerEventHistory events={events} eventsAttended={eventsAttended} hours={hours} />
      </DetailSections>
    </div>
  )
}
