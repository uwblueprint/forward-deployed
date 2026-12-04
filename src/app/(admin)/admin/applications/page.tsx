import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { requireRole } from "@/features/auth"
import { ApplicationQueue, listApplications } from "@/features/crm"

async function Applications() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const result = await listApplications()
  if (!result.ok) {
    console.error("Failed to load applications", result.error)
    return (
      <Alert variant="destructive">
        <AlertTitle>Couldn&apos;t load applications</AlertTitle>
        <AlertDescription>Refresh the page to try again.</AlertDescription>
      </Alert>
    )
  }

  // Server Component: renders once per request, after the request-bound query,
  // so this is the request's time. The queue reuses it for "days waiting".
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  return <ApplicationQueue applications={result.data} now={now} />
}

export default function AdminApplicationsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: "Volunteers", href: "/admin/volunteers" }, { label: "Applications" }]}
        title="Applications"
        description="Each volunteer's latest application, pending first."
      />

      <Suspense fallback={<p className="text-body-sm text-muted-foreground">Loading applications…</p>}>
        <Applications />
      </Suspense>
    </div>
  )
}
