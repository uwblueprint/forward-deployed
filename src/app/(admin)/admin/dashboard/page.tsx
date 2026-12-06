import { Suspense } from "react"

import { LoadingState } from "@/components/common/states"
import { DashboardOverview } from "@/features/dashboard"

export default function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  return (
    <Suspense fallback={<LoadingState rows={3} />}>
      <DashboardOverview searchParams={searchParams} />
    </Suspense>
  )
}
