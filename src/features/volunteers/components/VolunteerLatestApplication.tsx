import Link from "next/link"

import { ApplicationAnswers, NoteThread, type NoteThreadProps } from "@/components/common/applicant"
import { ApplicationStatusChip, DetailList, DetailRow, DetailSection, DetailSections } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate } from "@/lib/format"

import type { VolunteerLatestApplication as LatestApplication } from "../api/volunteerDetails"

export type VolunteerLatestApplicationProps = {
  /** Undefined while it loads; null when they haven't applied. */
  application: LatestApplication | null | undefined
  /** Set when it couldn't be loaded. */
  error?: string | null
  /** The application's internal notes; left out when the viewer can't see them (managers, their own). */
  notes?: Omit<NoteThreadProps, "className">
}

/**
 * The profile's Application tab (Figma "Volunteer Directory / Profile",
 * Application): the volunteer's latest application and their answers, with
 * a way into its review page, and for admins its internal notes.
 */
export function VolunteerLatestApplication({ application, error = null, notes }: VolunteerLatestApplicationProps) {
  if (error) return <p className="text-body-sm text-danger">{error}</p>
  if (application === undefined) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <span className="sr-only">Loading the application</span>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    )
  }
  if (application === null) return <p className="text-body-sm text-muted-foreground">No application yet.</p>

  return (
    <DetailSections>
      <DetailSection
        title="Latest application"
        action={
          <Link
            href={`/admin/applications/${application.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Open application
          </Link>
        }
      >
        <DetailList>
          <DetailRow label="Status">
            <ApplicationStatusChip status={application.status} />
          </DetailRow>
          <DetailRow label="Submitted">{formatDate(application.submittedAt)}</DetailRow>
          {application.reviewedAt && <DetailRow label="Decided">{formatDate(application.reviewedAt)}</DetailRow>}
          {application.applicantMessage && (
            <DetailRow label="Message to applicant">{application.applicantMessage}</DetailRow>
          )}
        </DetailList>
      </DetailSection>

      <DetailSection title="Application answers">
        <ApplicationAnswers answers={application.answers} size="md" />
      </DetailSection>

      {notes && <NoteThread {...notes} />}
    </DetailSections>
  )
}
