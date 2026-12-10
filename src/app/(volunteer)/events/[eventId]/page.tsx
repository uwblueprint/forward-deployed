import { Suspense } from "react"
import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { EventDetailLoading } from "@/features/events"

import { EventDetailContent } from "../_components/EventDetailContent"

/** The event page on a direct visit or refresh; from the list it opens as a modal instead. */
export default function EventPage({ params }: { params: Promise<{ eventId: string }> }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <Link
        href="/events"
        className="flex w-fit items-center gap-1.5 rounded-sm text-body-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        All events
      </Link>
      {/* clip, not hidden: hidden would make this the scroll container and unstick the action bar. */}
      <div className="overflow-clip rounded-xl border bg-background">
        <Suspense fallback={<EventDetailLoading />}>
          <EventDetailContent params={params} variant="page" />
        </Suspense>
      </div>
    </div>
  )
}
