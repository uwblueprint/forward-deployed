import { notFound } from "next/navigation"
import { Suspense } from "react"

import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import { ApplicationDetail, getApplicationReview, listApplications, nextPendingApplicationId } from "@/features/crm"

async function Application({ id }: { id: string }) {
  await requireRole(["admin", "manager"])

  const result = await getApplicationReview(id)
  if (!result.ok) {
    if (result.error.type === "not-found") notFound()
    console.error("Failed to load application", result.error)
    return (
      <ErrorState title="Couldn't load this application" description="Refresh the page to try again." />
    )
  }

  // Only a first decision moves the reviewer on, so only a pending application
  // needs to know who is next. If the queue can't be read, deciding still works.
  let nextApplicationId: string | null = null
  if (result.data.status === "pending") {
    const queue = await listApplications()
    if (queue.ok) nextApplicationId = nextPendingApplicationId(queue.data, result.data.id)
  }

  return <ApplicationDetail application={result.data} nextApplicationId={nextApplicationId} />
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
