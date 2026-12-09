import { UsersIcon } from "lucide-react"

import { StatusChip } from "@/components/common/data-display"
import type { Event } from "@/lib/adapters/types"

/**
 * Sign-ups against capacity (Figma staff event tile: "18 / 30 registered").
 * Green once the event is full, red while it still needs volunteers; an event
 * with no limit only shows the count.
 */
export function CapacityChip({ event }: { event: Pick<Event, "capacity" | "registration_count"> }) {
  const registered = event.registration_count ?? 0
  if (event.capacity == null) {
    return (
      <StatusChip tone="info" icon={UsersIcon}>
        {registered} registered
      </StatusChip>
    )
  }
  return (
    <StatusChip tone={registered >= event.capacity ? "success" : "danger"} icon={UsersIcon}>
      {registered} / {event.capacity} registered
    </StatusChip>
  )
}
