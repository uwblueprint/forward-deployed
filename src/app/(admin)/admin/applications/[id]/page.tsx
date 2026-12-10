import { notFound } from "next/navigation"
import { Suspense } from "react"

import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import {
  ApplicationDetail,
  getApplicationReview,
  getDefaultRejectionMessage,
  listApplications,
  nextPendingApplicationId,
} from "@/features/crm"

async function Application({ id }: { id: string }) {
  await requireRole(["admin", "manager"])

  const [result, queue, defaultMessage] = await Promise.all([
    getApplicationReview(id),
    listApplications(),
    getDefaultRejectionMessage(),
  ])
  if (!result.ok) {
    if (result.error.type === "not-found") notFound()
    console.error("Failed to load application", result.error)
    return (
      <ErrorState title="Couldn't load this application" description="Refresh the page to try again." />
    )
  }
  // The Applicants list and the move to the next applicant need the queue, and
  // the reject dialog previews the default message. Without them deciding still works.
  if (!queue.ok) console.error("Failed to load the applicants list", queue.error)
  if (!defaultMessage.ok) console.error("Failed to load the default rejection message", defaultMessage.error)

  // Only a first decision moves the reviewer on, so only a pending application
  // needs to know who is next.
  const nextApplicationId =
    queue.ok && result.data.status === "pending" ? nextPendingApplicationId(queue.data, result.data.id) : null

  // Server Component: renders once per request, after the request-bound queries,
  // so this is the request's time, for "N days ago" in the Applicants list.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()

  return (
    <ApplicationDetail
      application={result.data}
      nextApplicationId={nextApplicationId}
      applicants={queue.ok ? queue.data : undefined}
      now={now}
      defaultMessage={defaultMessage.ok ? defaultMessage.data : null}
    />
  )
}

export default function AdminApplicationPage({ params }: PageProps<"/admin/applications/[id]">) {
  return (
    <Suspense fallback={<LoadingState label="Loading application" />}>
      {params.then(({ id }) => (
        <Application id={id} />
      ))}
    </Suspense>
  )
}
