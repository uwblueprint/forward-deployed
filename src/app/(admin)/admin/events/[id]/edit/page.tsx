import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Breadcrumbs } from "@/components/common/data-display"
import { ErrorState, LoadingState } from "@/components/common/states"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { requireRole } from "@/features/auth"
import {
  EventForm,
  getEventCategories,
  getEventResources,
  getRegistrationQuestions,
  getStaffEvent,
} from "@/features/events"

async function EditEvent({ id }: { id: string }) {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  const [result, categories, questions, resources] = await Promise.all([
    getStaffEvent(id),
    getEventCategories(),
    getRegistrationQuestions(id),
    getEventResources(id),
  ])
  if (!result.ok) {
    // requireRole already handled signed-out and non-staff callers.
    if (result.error.type !== "backend") notFound()
    console.error("Failed to load event", result.error)
    return <ErrorState title="Couldn't load this event" description="Refresh the page to try again." />
  }
  const event = result.data
  // The form edits the event's questions, roles and documents as whole lists, so it must
  // start from what is saved: without them, saving would drop the ones it never saw.
  if (!questions.ok) console.error("Failed to load event questions", questions.error)
  if (!resources.ok) console.error("Failed to load event roles and documents", resources.error)
  if (!questions.ok || !resources.ok) {
    return <ErrorState title="Couldn't load this event" description="Refresh the page to try again." />
  }

  return (
    <>
      <Breadcrumbs
        placement="top-bar"
        items={[
          { label: "Events", href: "/admin/events" },
          { label: "Manage Event", href: `/admin/events/${event.id}` },
          { label: "Edit Event" },
        ]}
      />
      <h1 className="sr-only">Edit Event</h1>
      {event.status === "published" && (
        <Alert variant="info">
          <AlertDescription>This event is published, so volunteers see changes right away.</AlertDescription>
        </Alert>
      )}
      {/* Suggestions only; the form works without them. */}
      <EventForm
        event={event}
        categories={categories.ok ? categories.data : []}
        questions={questions.data}
        resources={resources.data}
      />
    </>
  )
}

// The same form and layout as Create Event (there is no separate edit frame).
export default function EditEventPage({ params }: PageProps<"/admin/events/[id]/edit">) {
  return (
    <div className="flex min-h-full flex-col gap-6">
      <Suspense fallback={<LoadingState label="Loading event" />}>
        {params.then(({ id }) => (
          <EditEvent id={id} />
        ))}
      </Suspense>
    </div>
  )
}
