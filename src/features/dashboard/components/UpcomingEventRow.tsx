import Link from "next/link"
import { UsersIcon } from "lucide-react"

import { LocationPill, StatusChip, type StatusTone } from "@/components/common/data-display"
import { buttonVariants } from "@/components/ui/button"
import { formatCompactTimeRange } from "@/features/events"
import { publicFileUrl } from "@/lib/storage"

import type { UpcomingEvent } from "../api/upcomingEvents"
import { capacityState, type CapacityState } from "../utils/capacity"

// Figma comment "adapt chips to capacity": amber once few or no spots are left.
const CAPACITY_TONE: Record<CapacityState, StatusTone> = {
  unlimited: "info",
  open: "info",
  "near-full": "warning",
  full: "warning",
}

function volunteersLabel(event: Pick<UpcomingEvent, "capacity" | "registration_count">) {
  const registered = event.registration_count ?? 0
  if (event.capacity == null) return registered === 1 ? "1 Volunteer" : `${registered} Volunteers`
  const label = `${registered}/${event.capacity} Volunteers`
  // The words say it too, not just the colour.
  return capacityState(event) === "full" ? `${label} · Full` : label
}

/** One event in a day card (Figma Admin Dashboard, "Frame 65"): cover, time, title, place, signups. */
export function UpcomingEventRow({ event }: { event: UpcomingEvent }) {
  const cover = publicFileUrl("event-covers", event.cover_image_path)

  return (
    <div className="flex gap-4 p-4">
      {cover && (
        // Decorative: the title sits beside it. A plain <img>: storage URLs aren't in
        // next/image's allowed hosts. Hidden on phones, where the row is too narrow.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt="" className="hidden size-[126px] shrink-0 rounded-sm object-cover sm:block" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col">
          <span className="text-body-sm text-tertiary-foreground">{formatCompactTimeRange(event)}</span>
          <span className="text-body-md font-medium text-foreground">{event.title}</span>
        </div>
        {event.location && <LocationPill location={event.location} className="min-h-10 rounded-sm p-2" />}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusChip tone={CAPACITY_TONE[capacityState(event)]} size="md" icon={UsersIcon}>
            {volunteersLabel(event)}
          </StatusChip>
          <Link href={`/admin/events/${event.id}`} className={buttonVariants({ variant: "outline" })}>
            Manage Event
          </Link>
        </div>
      </div>
    </div>
  )
}
