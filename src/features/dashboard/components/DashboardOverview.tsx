import Link from "next/link"
import { redirect } from "next/navigation"
import type { ReactNode } from "react"

import { MetricCard, type MetricCardProps } from "@/components/common/metrics"
import { accountIdentity } from "@/components/common/navigation"
import { EmptyState, ReloadErrorState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { getUserRole, requireRole } from "@/features/auth"

import { DashboardLayout } from "./DashboardLayout"
import { ProfileCard } from "./ProfileCard"
import { UpcomingEventsSection } from "./UpcomingEventsSection"
import { getDashboardCounts } from "../api/dashboardCounts"
import { getDashboardUpcomingEvents } from "../api/upcomingEvents"
import { getGreeting } from "../utils/greeting"

// Where the KPI cards and the review chip lead (Figma annotations): Event Management
// filtered to upcoming events, and CRM Applications filtered to Pending.
const DASHBOARD_LINKS = {
  upcomingEvents: "/admin/events?view=upcoming",
  volunteers: "/admin/volunteers",
  pendingApplications: "/admin/applications?status=pending",
} as const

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

// Figma state cards sit in the middle of the content area, 668px wide.
function CenteredState({ children }: { children: ReactNode }) {
  return <div className="flex min-h-full items-center justify-center md:p-2">{children}</div>
}

export async function DashboardOverview({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  // RLS still scopes rows to the admin's organization.
  const user = await requireRole(["admin", "manager"])
  const { page: pageParam } = await searchParams
  const page = parsePage(pageParam)

  const [role, counts, upcoming] = await Promise.all([
    getUserRole(user),
    getDashboardCounts(),
    getDashboardUpcomingEvents({ page }),
  ])

  if (!counts.ok || !upcoming.ok) {
    if (!counts.ok) console.error("Failed to load dashboard counts", counts.error)
    if (!upcoming.ok) console.error("Failed to load dashboard upcoming events", upcoming.error)
    // Figma "Admin Dashboard / Data unavailable".
    return (
      <CenteredState>
        <ReloadErrorState
          variant="card"
          titleAs="h1"
          className="max-w-167"
          title="Couldn’t load the dashboard"
          description="Try again to load your organization’s events, volunteers, and pending applications."
        />
      </CenteredState>
    )
  }

  // A page past the last one (an old link, or events that have since passed) goes to the last page.
  const lastPage = Math.max(1, Math.ceil(upcoming.data.totalCount / upcoming.data.pageSize))
  if (page > lastPage) redirect(lastPage === 1 ? "/admin/dashboard" : `/admin/dashboard?page=${lastPage}`)

  const { totalVolunteers, pendingApplications, upcomingEvents, totalEvents } = counts.data

  // Figma "Admin Dashboard / First use": only for an organization with nothing at all yet.
  if (totalVolunteers === 0 && totalEvents === 0 && pendingApplications === 0) {
    return (
      <CenteredState>
        <EmptyState
          variant="card"
          titleAs="h1"
          className="max-w-167"
          title="Set up your dashboard"
          description="Your organization has no events or volunteers yet. Create an event to start tracking registrations."
          action={
            <Link href="/admin/events/new" className={buttonVariants()}>
              Create Event
            </Link>
          }
        />
      </CenteredState>
    )
  }

  const metrics: MetricCardProps[] = [
    { label: "Upcoming Events", value: upcomingEvents, href: DASHBOARD_LINKS.upcomingEvents },
    {
      label: "Volunteers",
      value: totalVolunteers,
      href: DASHBOARD_LINKS.volunteers,
      // Figma: hidden when the review queue is clear.
      badge:
        pendingApplications > 0
          ? { label: `${pendingApplications} Awaiting Review`, href: DASHBOARD_LINKS.pendingApplications }
          : undefined,
    },
  ]
  const { name, email } = accountIdentity(user)

  return (
    <DashboardLayout
      main={
        <>
          {/* Figma: the greeting is a quiet line above the cards, not a page title. */}
          <div className="flex flex-col gap-2">
            <h1 className="text-caption-md text-muted-foreground">{getGreeting(firstNameOf(user.user_metadata))}</h1>
            <div className="flex flex-wrap gap-2">
              {metrics.map((metric) => (
                <MetricCard key={metric.label} {...metric} />
              ))}
            </div>
          </div>
          <div className="mt-5">
            <UpcomingEventsSection
              events={upcoming.data.events}
              page={upcoming.data.page}
              pageSize={upcoming.data.pageSize}
              totalCount={upcoming.data.totalCount}
            />
          </div>
        </>
      }
      aside={<ProfileCard name={name} email={email} role={role === "admin" ? "admin" : "manager"} />}
    />
  )
}
