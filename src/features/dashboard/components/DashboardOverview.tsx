import { MetricCard, type MetricCardProps } from "@/components/common/metrics"
import { EmptyState } from "@/components/common/states"
import { requireRole } from "@/features/auth"

import { DashboardErrorRetry } from "./DashboardErrorRetry"
import { UpcomingEventsSection } from "./UpcomingEventsSection"
import { getDashboardCounts } from "../api/dashboardCounts"
import { getDashboardUpcomingEvents } from "../api/upcomingEvents"
import { getGreeting } from "../utils/greeting"

// Anything that isn't a plain positive whole number falls back to page 1.
// Digits only and short, so "1e30" can't turn into an offset the database rejects.
function parsePage(value: string | undefined): number {
  if (!value || !/^\d{1,6}$/.test(value)) return 1
  return Math.max(1, Number(value))
}

// The person's own first name. No fallback to the email: "Good Morning, jsmith42" reads wrong.
function firstNameOf(metadata: Record<string, unknown> | undefined): string | null {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")
  return text(metadata?.first_name) || text(metadata?.full_name).split(" ")[0] || null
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
        description="Your organization has no events or volunteers yet. This page fills in once they exist."
      />
    )
  }

  const firstName = firstNameOf(user.user_metadata)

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
    // Figma "Admin Dashboard": the greeting is a quiet line above the cards, not a page title.
    // No padding of its own; the shell's <main> already pads every staff page.
    <div className="flex flex-col gap-6">
      <h1 className="text-body-md text-muted-foreground">{getGreeting(firstName)}</h1>
      <div className="flex flex-wrap gap-4">
        {metrics.map((metric) => (
          <MetricCard key={metric.label} {...metric} />
        ))}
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
