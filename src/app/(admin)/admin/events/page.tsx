import Link from "next/link"
import { PlusIcon } from "lucide-react"
import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { EmptyState, ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { requireRole } from "@/features/auth"
import { getEventsAction, StaffEventList } from "@/features/events"

function NewEventLink() {
  return (
    <Link href="/admin/events/new" className={buttonVariants()}>
      <PlusIcon aria-hidden data-icon="inline-start" />
      New event
    </Link>
  )
}

async function Events() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const result = await getEventsAction()
  if (!result.ok) {
    console.error("Failed to load events", result.error)
    return <ErrorState title="Couldn't load events" description="Refresh the page to try again." />
  }
  if (result.data.length === 0) {
    return (
      <EmptyState
        title="No events yet"
        description="Create one as a draft, then publish it when volunteers should see it."
        action={<NewEventLink />}
      />
    )
  }

  // Server Component: renders once per request, after the request-bound query above.
  // eslint-disable-next-line react-hooks/purity -- see above
  const now = Date.now()
  return <StaffEventList events={result.data} now={now} />
}

export default function AdminEventsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Events"
        description="Every event in your organization, drafts included."
        actions={<NewEventLink />}
      />

      <Suspense fallback={<LoadingState label="Loading events" />}>
        <Events />
      </Suspense>
    </div>
  )
}
