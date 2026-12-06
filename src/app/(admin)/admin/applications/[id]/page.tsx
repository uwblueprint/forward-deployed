import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { requireRole } from "@/features/auth"
import { ApplicationDetail, getApplicationReview, listApplications, nextPendingApplicationId } from "@/features/crm"

async function Application({ id }: { id: string }) {
  await requireRole(["admin", "manager"])

  const result = await getApplicationReview(id)
  if (!result.ok) {
    if (result.error.type === "not-found") notFound()
    console.error("Failed to load application", result.error)
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn&apos;t load this application</AlertTitle>
        <AlertDescription>Refresh the page to try again.</AlertDescription>
      </Alert>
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
    <Suspense fallback={<p className="text-body-sm text-muted-foreground">Loading application…</p>}>
      {params.then(({ id }) => (
        <Application id={id} />
      ))}
    </Suspense>
  )
}
