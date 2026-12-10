import Link from "next/link"
import { PlusIcon } from "lucide-react"
import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { requireRole } from "@/features/auth"
import { getEventsAction, StaffEventBrowser, type StaffEventTab } from "@/features/events"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

function NewEventLink() {
  return (
    <Link href="/admin/events/new" className={buttonVariants()}>
      <PlusIcon aria-hidden data-icon="inline-start" />
      Create Event
    </Link>
  )
}

/** The page title over a loading, empty or error state; the loaded page draws its own header. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Events" />
      {children}
    </div>
  )
}

/** `?view=past` opens the Past Events tab (dashboard and report links); anything else is upcoming. */
function tabFrom(params: Record<string, string | string[] | undefined>): StaffEventTab {
  return params.view === "past" ? "past" : "upcoming"
}

async function Events({ searchParams }: { searchParams: SearchParams }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const [result, params] = await Promise.all([getEventsAction(), searchParams])
  if (!result.ok) {
    console.error("Failed to load events", result.error)
    return (
      <Shell>
        <ErrorState title="Couldn't load events" description="Refresh the page to try again." />
      </Shell>
    )
  }
  if (result.data.length === 0) {
    return (
      <Shell>
        <EmptyState
          title="No events yet"
          description="Create one as a draft, then publish it when volunteers should see it."
          action={<NewEventLink />}
        />
      </Shell>
    )
  }

  // Server Component: renders once per request, after the request-bound query above.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  return <StaffEventBrowser events={result.data} now={now} initialTab={tabFrom(params)} />
}

export default function AdminEventsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <Shell>
          <LoadingState label="Loading events" />
        </Shell>
      }
    >
      <Events searchParams={searchParams} />
    </Suspense>
  )
}
