import Link from "next/link"
import { Suspense } from "react"

import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { RegisteredEventList, deriveEventState, getMyEventsAction } from "@/features/events"
import type { Event } from "@/lib/adapters"

function Group({ title, events }: { title: string; events: Event[] }) {
  if (events.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-header-sm">{title}</h2>
      <RegisteredEventList label={`${title} events`} events={events} />
    </section>
  )
}

const browseEvents = (
  <Link href="/events" className={buttonVariants()}>
    Find events
  </Link>
)

async function MyEvents() {
  const result = await getMyEventsAction()

  if (!result.ok) {
    if (result.error.type === "no-profile") {
      return (
        <EmptyState
          title="No registrations yet"
          description="Finish your volunteer application to sign up for events."
          action={browseEvents}
        />
      )
    }
    return <ErrorState title="Couldn't load your events" description="Something went wrong. Refresh the page to try again." />
  }

  const { upcoming, completed, cancelled } = result.data
  if (upcoming.length + completed.length + cancelled.length === 0) {
    return (
      <EmptyState title="No registrations yet" description="Events you sign up for show up here." action={browseEvents} />
    )
  }

  // Server Component: renders once per request, after the request-bound query above.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  // An event that is over but not yet marked completed by staff is in the past, not upcoming.
  const ended = (event: Event) => deriveEventState(event, now).phase === "ended"
  const past = [...upcoming.filter(ended), ...completed].sort((a, b) => b.starts_at.localeCompare(a.starts_at))

  return (
    <>
      <Group title="Upcoming" events={upcoming.filter((event) => !ended(event))} />
      <Group title="Past" events={past} />
      <Group title="Cancelled" events={cancelled} />
    </>
  )
}

export default function MyEventsPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6">
      <h1 className="text-header-lg">Your Registered Events</h1>
      <Suspense fallback={<LoadingState />}>
        <MyEvents />
      </Suspense>
    </div>
  )
}
