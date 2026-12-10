import Link from "next/link"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import {
  DetailList,
  DetailRow,
  DetailSection,
  DetailSections,
  DocumentLink,
  PageHeader,
  TagList,
} from "@/components/common/data-display"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { formatAnswer } from "@/lib/applicationAnswers"
import { formatDate, fullName } from "@/lib/format"

import type { ApplicationReview, ApplicationSummary } from "../api/applicationReview"
import { ApplicantsList } from "./ApplicantsList"
import { ApplicationDecisionPanel } from "./ApplicationDecisionPanel"
import { ApplicationNoteCard } from "./ApplicationNoteCard"
import { APPLICATION_STATUS_LABEL, ApplicationStatusBadge } from "./ApplicationStatusBadge"

export type ApplicationDetailProps = {
  application: ApplicationReview
  /** Another application still waiting, to move to after this one is decided. */
  nextApplicationId?: string | null
  /** The whole queue, for the Applicants list beside the application. Leave out to hide the list. */
  applicants?: ApplicationSummary[]
  /** The request's time, read on the server, for "N days ago" in the Applicants list. */
  now?: number
  /** The organization's default rejection message, shown in the reject dialog. */
  defaultMessage?: string | null
}

/**
 * One application for review (Figma "Volunteer CRM" > "Application
 * Management"): who applied and what they answered, with Accept and Reject
 * beside the name and every applicant listed on the right.
 */
export function ApplicationDetail({
  application,
  nextApplicationId = null,
  applicants,
  now,
  defaultMessage = null,
}: ApplicationDetailProps) {
  const { volunteer } = application
  const name = fullName(volunteer.user) || volunteer.user?.email || "This applicant"
  const reviewer = fullName(application.reviewer)
  const canDecide = !application.isOwn && application.isLatest
  const showApplicants = applicants !== undefined && now !== undefined

  return (
    <div className={showApplicants ? "grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]" : undefined}>
      <div className="flex min-w-0 flex-col gap-6">
        <PageHeader
          breadcrumbs={[
            { label: "Volunteers", href: "/admin/volunteers" },
            { label: "Applications", href: "/admin/applications" },
          ]}
          breadcrumbsPlacement="top-bar"
          title={name}
          badge={<ApplicationStatusBadge status={application.status} />}
          description={
            <>
              Submitted {formatDate(application.submittedAt)}
              {application.reviewedAt &&
                ` · ${APPLICATION_STATUS_LABEL[application.status]} ${formatDate(application.reviewedAt)}${reviewer ? ` by ${reviewer}` : ""}`}
              {" · "}
              <Link
                href={`/admin/volunteers/${volunteer.id}`}
                className="underline underline-offset-4 hover:text-foreground"
              >
                View profile
              </Link>
            </>
          }
          actions={
            canDecide && (
              <ApplicationDecisionPanel
                applicationId={application.id}
                applicantName={name}
                volunteerId={volunteer.id}
                status={application.status}
                applicantMessage={application.applicantMessage}
                defaultMessage={defaultMessage}
                canWriteNote={application.canManageNote}
                hasNote={application.note !== null}
                nextApplicationId={nextApplicationId}
              />
            )
          }
        />

        {application.isOwn ? (
          <Alert>
            <AlertTitle>This is your own application</AlertTitle>
            <AlertDescription>Another admin or manager has to review it.</AlertDescription>
          </Alert>
        ) : (
          !application.isLatest && (
            <Alert>
              <AlertTitle>This volunteer has applied again</AlertTitle>
              <AlertDescription>
                Only their latest application can be decided.{" "}
                {application.latestApplicationId && (
                  <Link
                    href={`/admin/applications/${application.latestApplicationId}`}
                    className="underline underline-offset-4"
                  >
                    Open the latest application
                  </Link>
                )}
              </AlertDescription>
            </Alert>
          )
        )}

        <DetailSections className="max-w-3xl">
          {/* Figma rules off the first three sections as one block. */}
          <div className="flex flex-col gap-6">
            <DetailSection title="Basic Information">
              <DetailList>
                <DetailRow label="Email">{volunteer.user?.email}</DetailRow>
                <DetailRow label="Phone">{volunteer.phone}</DetailRow>
                <DetailRow label="Location">{volunteer.location}</DetailRow>
                <DetailRow label="Emergency contact">
                  {[
                    volunteer.emergency_contact_name,
                    volunteer.emergency_contact_relationship && `(${volunteer.emergency_contact_relationship})`,
                    volunteer.emergency_contact_phone,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </DetailRow>
              </DetailList>
            </DetailSection>

            <DetailSection title="Skills and interests">
              <TagList items={volunteer.skills} empty="None listed." />
            </DetailSection>

            <DetailSection title="Documents">
              <div className="flex flex-col gap-2">
                <h3 className="text-body-sm text-muted-foreground">Resume</h3>
                {application.hasResume ? (
                  <DocumentLink href={`/admin/applications/${application.id}/resume`} name="View resume" detail="PDF" />
                ) : (
                  <p className="text-body-sm text-muted-foreground">No resume was submitted.</p>
                )}
              </div>
            </DetailSection>
          </div>

          <DetailSection title="Availability">
            <AvailabilityGrid value={volunteer.availability} legend />
          </DetailSection>

          <DetailSection title="Application answers">
            {application.answers.length === 0 ? (
              <p className="text-body-sm text-muted-foreground">This application had no questions.</p>
            ) : (
              <dl className="flex flex-col gap-4">
                {application.answers.map((answer) => (
                  <div key={answer.questionId} className="flex flex-col gap-0.5">
                    <dt className="text-caption-md text-muted-foreground">{answer.question}</dt>
                    <dd
                      className={
                        answer.answer === null
                          ? "text-body-sm text-muted-foreground"
                          : "text-body-sm wrap-anywhere whitespace-pre-wrap"
                      }
                    >
                      {formatAnswer(answer.answer)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </DetailSection>

          {application.status === "rejected" && (
            <DetailSection title="Message to applicant" description="Shown to the applicant with their rejection.">
              <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">
                {application.applicantMessage ?? <span className="text-muted-foreground">No message.</span>}
              </p>
            </DetailSection>
          )}

          {application.canManageNote && <ApplicationNoteCard applicationId={application.id} note={application.note} />}

          {application.otherApplications.length > 0 && (
            <DetailSection title="Other applications">
              <ul className="flex flex-col divide-y">
                {application.otherApplications.map((other) => (
                  <li key={other.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/admin/applications/${other.id}`}
                        className="text-body-sm underline underline-offset-4"
                      >
                        Submitted {formatDate(other.submittedAt)}
                      </Link>
                      <ApplicationStatusBadge status={other.status} />
                    </div>
                    {other.applicantMessage && (
                      <p className="text-caption-md wrap-anywhere text-muted-foreground">“{other.applicantMessage}”</p>
                    )}
                  </li>
                ))}
              </ul>
            </DetailSection>
          )}
        </DetailSections>
      </div>

      {showApplicants && (
        <aside className="lg:sticky lg:top-4">
          <ApplicantsList applications={applicants} currentId={application.id} now={now} />
        </aside>
      )}
    </div>
  )
}
