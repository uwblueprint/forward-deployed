import { notFound } from "next/navigation"
import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import { EventForm, getEventCategories, getStaffEvent } from "@/features/events"

async function EditEvent({ id }: { id: string }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const [result, categories] = await Promise.all([getStaffEvent(id), getEventCategories()])
  if (!result.ok) {
    // requireRole already handled signed-out and non-staff callers.
    if (result.error.type !== "backend") notFound()
    console.error("Failed to load event", result.error)
    return <ErrorState title="Couldn't load this event" description="Refresh the page to try again." />
  }
  const event = result.data

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[
          { label: "Events", href: "/admin/events" },
          { label: "Manage Event", href: `/admin/events/${event.id}` },
          { label: "Edit Event" },
        ]}
        title="Edit Event"
        description={
          event.status === "published"
            ? "This event is published, so volunteers see changes right away."
            : undefined
        }
      />
      {/* Suggestions only; the form works without them. */}
      <EventForm event={event} categories={categories.ok ? categories.data : []} />
    </div>
  )
}

export default function EditEventPage({ params }: PageProps<"/admin/events/[id]/edit">) {
  return (
    <Suspense fallback={<LoadingState label="Loading event" />}>
      {params.then(({ id }) => (
        <EditEvent id={id} />
      ))}
    </Suspense>
  )
}
