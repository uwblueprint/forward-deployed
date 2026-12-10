import { UsersIcon } from "lucide-react"

import { StatusChip, type StatusChipSize } from "@/components/common/data-display"
import type { Event } from "@/lib/adapters/types"

/**
 * Sign-ups against capacity (Figma staff event tile: "18 / 30 registered", a
 * 32px chip). Green once the event is full, red while it still needs
 * volunteers; an event with no limit only shows the count.
 */
export function CapacityChip({
  event,
  size = "md",
}: {
  event: Pick<Event, "capacity" | "registration_count">
  size?: StatusChipSize
}) {
  const registered = event.registration_count ?? 0
  if (event.capacity == null) {
    return (
      <StatusChip tone="info" size={size} icon={UsersIcon}>
        {registered} registered
      </StatusChip>
    )
  }
  return (
    <StatusChip tone={registered >= event.capacity ? "success" : "danger"} size={size} icon={UsersIcon}>
      {registered} / {event.capacity} registered
    </StatusChip>
  )
}
