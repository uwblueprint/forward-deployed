import Link from "next/link"

import { DetailList, DetailRow, DetailSection, VolunteerStatusChip } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import { formatDate } from "@/lib/format"

import type { VolunteerLatestApplication as LatestApplication } from "../api/volunteerDetails"

/** The volunteer's most recent application, with a way into its review page. */
export function VolunteerLatestApplication({ application }: { application: LatestApplication | null }) {
  return (
    <DetailSection
      title="Latest application"
      action={
        application && (
          <Link
            href={`/admin/applications/${application.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Open application
          </Link>
        )
      }
    >
      {application ? (
        <DetailList>
          <DetailRow label="Status">
            <VolunteerStatusChip status={application.status} />
          </DetailRow>
          <DetailRow label="Submitted">{formatDate(application.submittedAt)}</DetailRow>
          <DetailRow label="Reviewed">{application.reviewedAt && formatDate(application.reviewedAt)}</DetailRow>
          <DetailRow label="Resume">
            {application.hasResume && (
              <a
                href={`/admin/applications/${application.id}/resume`}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                View resume (PDF)
              </a>
            )}
          </DetailRow>
          {application.applicantMessage && (
            <DetailRow label="Message to the volunteer">{application.applicantMessage}</DetailRow>
          )}
        </DetailList>
      ) : (
        <p className="text-body-sm text-muted-foreground">No application yet.</p>
      )}
    </DetailSection>
  )
}
