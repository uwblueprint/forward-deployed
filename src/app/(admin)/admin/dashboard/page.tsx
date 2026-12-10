import { Suspense } from "react"

import { DashboardOverview, DashboardSkeleton } from "@/features/dashboard"

export default function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardOverview searchParams={searchParams} />
    </Suspense>
  )
}
