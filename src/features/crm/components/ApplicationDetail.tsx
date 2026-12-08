import Link from "next/link"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import {
  DetailList,
  DetailRow,
  DetailSection,
  DetailSections,
  InitialsAvatar,
  PageHeader,
  Panel,
  TagList,
} from "@/components/common/data-display"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { capitalize, formatDate, fullName } from "@/lib/format"

import type { ApplicationReview } from "../api/applicationReview"
import { ApplicationDecisionPanel } from "./ApplicationDecisionPanel"
import { ApplicationNoteCard } from "./ApplicationNoteCard"
import { ApplicationStatusBadge } from "./ApplicationStatusBadge"
import { formatAnswer } from "./format"

export type ApplicationDetailProps = {
  application: ApplicationReview
  /** Another application still waiting, to move to after this one is decided. */
  nextApplicationId?: string | null
}

/**
 * One application for review (Figma "Volunteer CRM" > application): who
 * applied and what they answered in the main column, the decision and its
 * context beside it.
 */
export function ApplicationDetail({ application, nextApplicationId = null }: ApplicationDetailProps) {
  const { volunteer } = application
  const name = fullName(volunteer.user) || volunteer.user?.email || "This applicant"
  const reviewer = fullName(application.reviewer)
  const canDecide = !application.isOwn && application.isLatest
  const hasAside =
    application.status === "rejected" || application.canManageNote || application.otherApplications.length > 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: "Volunteers", href: "/admin/volunteers" },
          { label: "Applications", href: "/admin/applications" },
          { label: name },
        ]}
        leading={<InitialsAvatar name={name} size="lg" />}
        title={name}
        badge={<ApplicationStatusBadge status={application.status} />}
        description={
          <>
            Submitted {formatDate(application.submittedAt)}
            {application.reviewedAt &&
              ` · ${capitalize(application.status)} ${formatDate(application.reviewedAt)}${reviewer ? ` by ${reviewer}` : ""}`}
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
              status={application.status}
              applicantMessage={application.applicantMessage}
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

      <div className={hasAside ? "grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]" : undefined}>
        <DetailSections className="max-w-3xl">
          <DetailSection title="Basic information">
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

          <DetailSection title="Availability">
            <AvailabilityGrid value={volunteer.availability} />
          </DetailSection>

          <DetailSection title="Resume">
            {application.hasResume ? (
              <a
                href={`/admin/applications/${application.id}/resume`}
                target="_blank"
                rel="noreferrer"
                className="text-body-sm underline underline-offset-4"
              >
                View resume (PDF)
              </a>
            ) : (
              <p className="text-body-sm text-muted-foreground">No resume was submitted.</p>
            )}
          </DetailSection>

          <DetailSection title="Application answers" description="The organization's questions as they were asked.">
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
        </DetailSections>

        {hasAside && (
          <aside className="flex flex-col gap-4">
            {application.status === "rejected" && (
              <Panel title="Message to the volunteer" description="Shown to the volunteer with their rejection.">
                <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">
                  {application.applicantMessage ?? <span className="text-muted-foreground">No message.</span>}
                </p>
              </Panel>
            )}

            {application.canManageNote && (
              <ApplicationNoteCard applicationId={application.id} note={application.note} />
            )}

            {application.otherApplications.length > 0 && (
              <Panel title="Other applications">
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
                        <p className="text-caption-md wrap-anywhere text-muted-foreground">
                          “{other.applicantMessage}”
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
