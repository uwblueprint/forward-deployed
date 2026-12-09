import Link from "next/link"
import { Suspense } from "react"
import { ArrowUpRightIcon } from "lucide-react"

import { accountIdentity } from "@/components/common/navigation"
import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { requireRole } from "@/features/auth"
import { ApplicationNotice, DiscoverEventCard, ImpactCard, RegisteredEventList, getVolunteerHomeAction } from "@/features/events"

// How many of each the home page previews; the full lists live on their own pages.
const UPCOMING_SHOWN = 3
const DISCOVER_SHOWN = 8

// Only a real name: accountIdentity falls back to the email, which is no way to greet someone.
function givenName(metadata: Record<string, unknown> | undefined): string | null {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")
  return text(metadata?.first_name) || text(metadata?.full_name).split(/\s+/)[0] || null
}

async function VolunteerDashboard() {
  // Volunteer area policy (volunteer only) is pending team confirmation.
  const user = await requireRole("volunteer")
  const { name, email } = accountIdentity(user)
  const firstName = givenName(user.user_metadata)
  const result = await getVolunteerHomeAction()

  if (!result.ok) {
    return (
      <ErrorState title="Couldn't load your dashboard" description="Something went wrong. Refresh the page to try again." />
    )
  }

  const { volunteerStatus, upcoming, discover, hours, eventsAttended } = result.data
  const canSignUp = volunteerStatus === "approved"

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6">
      <h1 className="text-header-lg">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>

      <ApplicationNotice status={volunteerStatus} />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="your-events" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="your-events" className="text-header-md">
              Your Events
            </h2>
            <Link href="/my-events" className={buttonVariants({ variant: "secondary" })}>
              View all registrations <ArrowUpRightIcon aria-hidden />
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState title="No upcoming events" description="Events you sign up for show up here." />
          ) : (
            <RegisteredEventList label="Your upcoming events" events={upcoming.slice(0, UPCOMING_SHOWN)} />
          )}
        </section>

        <section aria-labelledby="your-impact" className="flex flex-col gap-4">
          <h2 id="your-impact" className="text-header-md">
            Your Impact
          </h2>
          <ImpactCard name={name} email={email} hours={hours} eventsCompleted={eventsAttended} />
        </section>
      </div>

      <section
        aria-labelledby="discover-events"
        className="flex flex-col gap-4 rounded-xl bg-linear-to-b from-selected to-background p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="discover-events" className="text-header-md">
              Discover Events
            </h2>
            <p className="text-body-md text-muted-foreground">
              {canSignUp ? "Open events you can sign up for." : "Events that are open for sign-up."}
            </p>
          </div>
          <Link href="/events" className={buttonVariants()}>
            View all events <ArrowUpRightIcon aria-hidden />
          </Link>
        </div>
        {discover.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">No open events right now. Check back soon.</p>
        ) : (
          <ul aria-label="Open events" className="-mx-2 flex gap-2 overflow-x-auto pb-2">
            {discover.slice(0, DISCOVER_SHOWN).map((event) => (
              <li key={event.id}>
                <DiscoverEventCard event={event} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default function VolunteerDashboardPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <VolunteerDashboard />
    </Suspense>
  )
}
