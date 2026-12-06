import { accountIdentity } from "@/components/common/navigation"
import { MetricCard, type MetricCardProps } from "@/components/common/metrics"
import { EmptyState } from "@/components/common/states"
import { requireRole } from "@/features/auth"

import { DashboardErrorRetry } from "./DashboardErrorRetry"
import { UpcomingEventsSection } from "./UpcomingEventsSection"
import { getDashboardCounts } from "../api/dashboardCounts"
import { getDashboardUpcomingEvents } from "../api/upcomingEvents"
import { getGreeting } from "../utils/greeting"

// Anything that isn't a positive integer (missing, non-numeric, zero,
// negative, or a decimal) falls back to page 1.
function parsePage(value: string | undefined): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

export async function DashboardOverview({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  // RLS still scopes rows to the admin's organization.
  const user = await requireRole(["admin", "manager"])
  const { page: pageParam } = await searchParams
  const page = parsePage(pageParam)

  const [counts, upcoming] = await Promise.all([getDashboardCounts(), getDashboardUpcomingEvents({ page })])

  if (!counts.ok || !upcoming.ok) {
    if (!counts.ok) console.error("Failed to load dashboard counts", counts.error)
    if (!upcoming.ok) console.error("Failed to load dashboard upcoming events", upcoming.error)
    return (
      <DashboardErrorRetry
        title="Couldn't load the dashboard"
        description="Try again to load your organization's events, volunteers, and pending applications."
      />
    )
  }

  const { totalVolunteers, pendingApplications, upcomingEvents } = counts.data

  if (totalVolunteers === 0 && upcomingEvents === 0 && pendingApplications === 0) {
    return (
      <EmptyState
        title="Set up your dashboard"
        description="Your organization has no events or volunteers yet. Create an event to start tracking registrations."
      />
    )
  }

  const firstName = accountIdentity(user).name.split(" ")[0]

  const metrics: MetricCardProps[] = [
    { label: "Upcoming Events", value: upcomingEvents, href: "/admin/events" },
    {
      label: "Volunteers",
      value: totalVolunteers,
      href: "/admin/volunteers",
      badge:
        pendingApplications > 0
          ? { label: `${pendingApplications} Awaiting Review`, href: "/admin/applications" }
          : undefined,
    },
  ]

  return (
    <div className="flex flex-col gap-8 p-8">
      <div className="flex flex-col gap-4">
        <p className="text-body-sm text-muted-foreground">{getGreeting(firstName)}</p>
        <div className="flex flex-wrap gap-2">
          {metrics.map((metric) => (
            <MetricCard key={metric.label} {...metric} />
          ))}
        </div>
      </div>
      <UpcomingEventsSection
        events={upcoming.data.events}
        page={upcoming.data.page}
        pageSize={upcoming.data.pageSize}
        totalCount={upcoming.data.totalCount}
      />
    </div>
  )
}
