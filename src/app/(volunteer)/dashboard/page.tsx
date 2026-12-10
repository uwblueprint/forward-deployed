import Link from "next/link"
import { Suspense } from "react"
import { ArrowUpRightIcon } from "lucide-react"

import { accountIdentity } from "@/components/common/navigation"
import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { requireRole } from "@/features/auth"
import {
  DiscoverEventCard,
  EligibilityNotice,
  ImpactCard,
  RegisteredEventList,
  eventsPageHref,
  getVolunteerHomeAction,
} from "@/features/events"
import { getMyName } from "@/features/volunteers"
import { publicFileUrl } from "@/lib/storage"

// How many of each the home page previews; the full lists live on the Events page.
const UPCOMING_SHOWN = 3
const DISCOVER_SHOWN = 8

// Only a real name: accountIdentity falls back to the email, which is no way to greet someone.
function givenName(metadata: Record<string, unknown> | undefined): string | null {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")
  return text(metadata?.first_name) || text(metadata?.full_name).split(/\s+/)[0] || null
}

const registeredHref = eventsPageHref({ tab: "registered", view: "grid", month: "" })

async function VolunteerDashboard() {
  // Volunteer area policy (volunteer only) is pending team confirmation.
  const user = await requireRole("volunteer")
  const [savedName, result] = await Promise.all([getMyName(), getVolunteerHomeAction()])
  // The name saved in Settings; the sign-in's metadata keeps the one given at sign-up.
  const metadata = savedName ? { first_name: savedName.firstName, last_name: savedName.lastName } : user.user_metadata
  const { name, email } = accountIdentity({ email: user.email, user_metadata: metadata })
  const firstName = givenName(metadata)

  if (!result.ok) {
    return (
      <ErrorState title="Couldn't load your dashboard" description="Something went wrong. Refresh the page to try again." />
    )
  }

  const { volunteerStatus, upcoming, pending, rejected, discover, hours, eventsAttended, avatarPath, bio } = result.data
  // Server Component: renders once per request, after the request-bound reads above.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()

  return (
    <div className="flex flex-col gap-8">
      {/* Not in Figma: someone who can't register yet lands here, so the way to their application starts here too. */}
      <EligibilityNotice status={volunteerStatus} className="mx-auto max-w-6xl" />
      {/* Figma "01 / Action-first" home: Your Events beside a narrow Your Impact card. */}
      <div className="mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <section aria-labelledby="your-events" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col gap-1">
              {/* Figma's greeting is a small grey line; the phone frame starts straight at "Your Events". */}
              <h1 className="text-body-sm text-muted-foreground max-sm:sr-only">
                {firstName ? `Welcome, ${firstName}` : "Welcome"}
              </h1>
              <h2 id="your-events" className="text-header-md">
                Your Events
              </h2>
            </div>
            <Link href={registeredHref} className={buttonVariants({ variant: "outline" })}>
              View all registrations <ArrowUpRightIcon aria-hidden />
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <EmptyState title="No upcoming events" description="Events you sign up for show up here." />
          ) : (
            <RegisteredEventList
              label="Your upcoming events"
              events={upcoming.slice(0, UPCOMING_SHOWN)}
              pendingEventIds={pending}
              rejectedEventIds={rejected}
              now={now}
            />
          )}
        </section>

        {/* The phone frame has no Impact card; its numbers stay on the desktop home. */}
        <section aria-labelledby="your-impact" className="flex flex-col gap-4 max-sm:hidden lg:pt-7">
          <h2 id="your-impact" className="text-header-md">
            Your Impact
          </h2>
          <ImpactCard
            name={name}
            email={email}
            hours={hours}
            eventsCompleted={eventsAttended}
            avatarSrc={publicFileUrl("avatars", avatarPath)}
            bio={bio}
          />
        </section>
      </div>

      {/* Full-bleed band: it runs to the edges of the content area, past the page padding. */}
      <section
        aria-labelledby="discover-events"
        className="-mx-4 -mb-4 bg-linear-to-b from-selected to-canvas px-4 py-6 md:-mx-6 md:-mb-6 md:px-6 md:py-8"
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="discover-events" className="text-header-md">
                Discover Events
              </h2>
              <p className="text-body-md text-muted-foreground max-sm:hidden">Discover volunteer experiences.</p>
            </div>
            <Link href="/events" className={buttonVariants({ className: "max-sm:hidden" })}>
              View all events <ArrowUpRightIcon aria-hidden />
            </Link>
          </div>
          {discover.length === 0 ? (
            <p className="text-body-sm text-muted-foreground">No open events right now. Check back soon.</p>
          ) : (
            <ul aria-label="Open events" className="-mx-2 flex gap-2 overflow-x-auto pb-2">
              {discover.slice(0, DISCOVER_SHOWN).map((event) => (
                <li key={event.id}>
                  <DiscoverEventCard event={event} now={now} />
                </li>
              ))}
            </ul>
          )}
        </div>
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
