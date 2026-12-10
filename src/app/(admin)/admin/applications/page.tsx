import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import { ApplicationQueue, getDefaultRejectionMessage, listApplications } from "@/features/crm"

const HEADER = (
  <PageHeader
    breadcrumbs={[{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Applications" }]}
    breadcrumbsPlacement="top-bar"
    title="Volunteer Applications"
  />
)

async function Applications() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const [result, defaultMessage] = await Promise.all([listApplications(), getDefaultRejectionMessage()])
  if (!result.ok) {
    console.error("Failed to load applications", result.error)
    return (
      <div className="flex flex-col gap-6">
        {HEADER}
        <ErrorState title="Couldn't load applications" description="Refresh the page to try again." />
      </div>
    )
  }
  // Without it the reject dialog just doesn't preview the default; rejecting still works.
  if (!defaultMessage.ok) console.error("Failed to load the default rejection message", defaultMessage.error)

  // Server Component: renders once per request, after the request-bound query,
  // so this is the request's time. The queue reuses it for "days waiting".
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  return (
    <ApplicationQueue
      applications={result.data}
      now={now}
      defaultMessage={defaultMessage.ok ? defaultMessage.data : null}
    />
  )
}

// The queue draws its own header: Figma puts the overdue banner above the title.
export default function AdminApplicationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          {HEADER}
          <LoadingState label="Loading applications" />
        </div>
      }
    >
      <Applications />
    </Suspense>
  )
}
