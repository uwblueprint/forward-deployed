import { StatusChip, type StatusTone } from "@/components/common/data-display"
import type { Event } from "@/lib/adapters/types"

import { deriveEventState } from "../utils/eventState"

/**
 * What staff call an event's state. A published event whose end has passed
 * stays published until someone marks it completed, so it reads as "Ended".
 */
export function staffEventStatus(
  event: Pick<Event, "status" | "starts_at" | "ends_at">,
  now: number
): { label: string; tone: StatusTone } {
  switch (event.status) {
    case "draft":
      return { label: "Draft", tone: "neutral" }
    case "cancelled":
      return { label: "Cancelled", tone: "danger" }
    case "completed":
      return { label: "Completed", tone: "success" }
    case "published": {
      const { phase } = deriveEventState(event as Event, now)
      if (phase === "ended") return { label: "Ended", tone: "warning" }
      if (phase === "in-progress") return { label: "In progress", tone: "info" }
      return { label: "Published", tone: "info" }
    }
  }
}

export function StaffEventStatusChip({
  event,
  now,
}: {
  event: Pick<Event, "status" | "starts_at" | "ends_at">
  now: number
}) {
  const { label, tone } = staffEventStatus(event, now)
  return <StatusChip tone={tone}>{label}</StatusChip>
}
