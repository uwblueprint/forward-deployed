import { spotsLeft } from "@/features/events"
import type { Event } from "@/lib/adapters/types"

// An event is "near full" once this many spots or fewer remain. The handoff note leaves
// the threshold open ("Confirm ... the capacity alert threshold").
export const NEAR_FULL_THRESHOLD = 2

/** How full an event is: no limit, room left, near full, or full (or over). */
export type CapacityState = "unlimited" | "open" | "near-full" | "full"

export function capacityState(event: Pick<Event, "capacity" | "registration_count">): CapacityState {
  const left = spotsLeft(event)
  if (left === null) return "unlimited"
  if (left === 0) return "full"
  return left <= NEAR_FULL_THRESHOLD ? "near-full" : "open"
}
