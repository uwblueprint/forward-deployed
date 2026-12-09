import { Suspense } from "react"

import { ErrorState, LoadingState } from "@/components/common/states"
import { AnalyticsReportView, getAnalyticsReport } from "@/features/analytics"
import { requireRole } from "@/features/auth"

async function Analytics() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])
  const result = await getAnalyticsReport()

  if (!result.ok) {
    return <ErrorState title="Couldn't load the report" description="Something went wrong. Refresh the page to try again." />
  }

  return <AnalyticsReportView report={result.data} />
}

export default function AdminAnalyticsPage() {
  return (
    <Suspense fallback={<LoadingState rows={3} />}>
      <Analytics />
    </Suspense>
  )
}
