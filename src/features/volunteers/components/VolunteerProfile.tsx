"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { Minimize2Icon, XIcon } from "lucide-react"

import { Breadcrumbs, DetailRow, DetailSection, type BreadcrumbItem } from "@/components/common/data-display"
import { Button, buttonVariants } from "@/components/ui/button"
import { formatDate } from "@/lib/format"

import { addVolunteerApplicationNoteAction, deleteVolunteerApplicationNoteAction } from "../api/actions"
import type { VolunteerDetails } from "../api/volunteerDetails"
import { UserNameForm } from "./UserNameForm"
import { VolunteerEventHistory } from "./VolunteerEventHistory"
import { VolunteerProfileContent } from "./VolunteerProfileContent"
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

/**
 * Staff view of one volunteer on its own page (Figma "Volunteer Directory /
 * Profile", expanded): the flyout's Profile and Application tabs, plus the
 * emergency contact, dates and event history, and Rename and Edit.
 */
export function VolunteerProfile({ details, canRename }: VolunteerProfileProps) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const { volunteer, user, latestApplication, events, eventsAttended, hours } = details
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

  const emergencyContact = [
    volunteer.emergency_contact_name,
    volunteer.emergency_contact_relationship && `(${volunteer.emergency_contact_relationship})`,
    volunteer.emergency_contact_phone && `· ${volunteer.emergency_contact_phone}`,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <div className="flex flex-col gap-4">
      <Breadcrumbs items={BREADCRUMBS} placement="top-bar" />

      <div className="relative flex flex-col gap-4">
        {/* Figma puts these at the page's top right, beside the centred profile. */}
        <div className="flex justify-end gap-2 lg:absolute lg:top-0 lg:right-0">
          <Link
            href={`/admin/volunteers?volunteer=${volunteer.id}`}
            aria-label="Show in the directory"
            className={buttonVariants({ variant: "outline", size: "icon" })}
          >
            <Minimize2Icon aria-hidden />
          </Link>
          <Link
            href="/admin/volunteers"
            aria-label="Close profile"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            <XIcon aria-hidden />
          </Link>
        </div>

        <div className="mx-auto w-full max-w-2xl">
          <VolunteerProfileContent
            volunteer={volunteer}
            user={user}
            application={latestApplication}
            lastActive={details.lastActive}
            hours={hours}
            signedWaivers={details.signedWaivers}
            notes={
              details.canManageNotes && latestApplication
                ? {
                    entries: details.notes,
                    onAdd: (body) => addVolunteerApplicationNoteAction(latestApplication.id, body),
                    onDelete: deleteVolunteerApplicationNoteAction,
                  }
                : undefined
            }
            headingLevel={1}
            header={
              renaming && user ? (
                <UserNameForm
                  userId={user.id}
                  initialValues={{ firstName: user.first_name ?? "", lastName: user.last_name ?? "" }}
                  onSaved={() => saved(() => setRenaming(false))}
                  onCancel={() => setRenaming(false)}
                />
              ) : undefined
            }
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
            moreBasicRows={
              <>
                <DetailRow label="Emergency contact">{emergencyContact}</DetailRow>
                {joinedAt && <DetailRow label="Joined">{formatDate(joinedAt)}</DetailRow>}
                <DetailRow label="Signed up">{formatDate(volunteer.created_at)}</DetailRow>
              </>
            }
            moreSections={<VolunteerEventHistory events={events} eventsAttended={eventsAttended} hours={hours} />}
            profileOverride={
              editing ? (
                <DetailSection title="Edit profile">
                  <VolunteerProfileForm
                    volunteerId={volunteer.id}
                    initialValues={formValues(details)}
                    skillOptions={details.skillOptions}
                    onSaved={() => saved(() => setEditing(false))}
                    onCancel={() => setEditing(false)}
                  />
                </DetailSection>
              ) : undefined
            }
          />
        </div>
      </div>
    </div>
  )
}
