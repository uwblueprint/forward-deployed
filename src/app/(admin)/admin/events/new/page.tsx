import { Suspense } from "react"

import { PageHeader } from "@/components/common/data-display"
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

export default function NewEventPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={[{ label: "Events", href: "/admin/events" }, { label: "Create Event" }]}
        title="Create Event"
        description="It's saved as a draft. Volunteers see it once you publish it."
      />

      <Suspense fallback={<LoadingState label="Loading" />}>
        <NewEvent />
      </Suspense>
    </div>
  )
}
