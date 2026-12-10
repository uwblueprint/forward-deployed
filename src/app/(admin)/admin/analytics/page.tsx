import { Suspense } from "react"

import { ReloadErrorState } from "@/components/common/states"
import { AnalyticsReportView, AnalyticsSkeleton, getAnalyticsReport } from "@/features/analytics"
import { requireRole } from "@/features/auth"

async function Analytics() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])
  const result = await getAnalyticsReport()

  if (!result.ok) {
    console.error("Failed to load the analytics report", result.error)
    // Same state card as the dashboard's "Data unavailable" (Reporting has no error frame).
    return (
      <div className="flex min-h-full items-center justify-center md:p-2">
        <ReloadErrorState
          variant="card"
          titleAs="h1"
          className="max-w-167"
          title="Couldn’t load the report"
          description="Try again to load your organization’s completed events, volunteers, and hours."
        />
      </div>
    )
  }

  return <AnalyticsReportView report={result.data} />
}

export default function AdminAnalyticsPage() {
  return (
    <Suspense fallback={<AnalyticsSkeleton />}>
      <Analytics />
    </Suspense>
  )
}
