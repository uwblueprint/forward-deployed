import { Suspense } from "react"

import { Breadcrumbs } from "@/components/common/data-display"
import { LoadingState } from "@/components/common/states"
import { requireRole } from "@/features/auth"
import { EventForm, getEventCategories } from "@/features/events"

async function NewEvent() {
  // Pages render alongside the layout, so the layout's check doesn't gate this fetch.
  await requireRole(["admin", "manager"])

  // Suggestions only; the form works without them.
  const categories = await getEventCategories()
  return <EventForm categories={categories.ok ? categories.data : []} />
}

// Figma `1284:73644` names the page in the top bar and has no heading in the content: the
// form's "Event Name" leads. The h1 stays for screen readers. min-h-full lets the form pin
// its button bar to the bottom.
export default function NewEventPage() {
  return (
    <div className="flex min-h-full flex-col gap-6">
      <Breadcrumbs placement="top-bar" items={[{ label: "Events", href: "/admin/events" }, { label: "Create Event" }]} />
      <h1 className="sr-only">Create Event</h1>

      <Suspense fallback={<LoadingState label="Loading" />}>
        <NewEvent />
      </Suspense>
    </div>
  )
}
