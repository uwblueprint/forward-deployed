import { APPLICATION_STATUS_LABEL } from "@/components/common/data-display"
import { toCsv } from "@/lib/csv"
import { formatTableDate } from "@/lib/format"

import type { ApplicationSummary } from "../api/applicationReview"
import { applicantName, daysSince } from "./format"

/** The applications as a CSV file, one row each, in the order given. */
export function applicationsCsv(applications: ApplicationSummary[], now: number): string {
  return toCsv([
    ["Name", "Email", "Status", "Submitted", "Decided", "Days waiting"],
    ...applications.map((application) => [
      applicantName(application),
      application.applicant?.email ?? null,
      APPLICATION_STATUS_LABEL[application.status],
      formatTableDate(application.submittedAt),
      application.reviewedAt ? formatTableDate(application.reviewedAt) : null,
      // Only an undecided application is still waiting.
      application.status === "pending" ? daysSince(application.submittedAt, now) : null,
    ]),
  ])
}
