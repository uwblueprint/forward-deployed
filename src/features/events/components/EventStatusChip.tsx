import {
  BanIcon,
  CheckIcon,
  CircleCheckIcon,
  ClockIcon,
  UsersIcon,
  WindIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"

import { StatusChip, type StatusChipSize, type StatusTone } from "@/components/common/data-display"
import type { Event } from "@/lib/adapters/types"
import { cn } from "@/lib/utils"

import { deriveEventState } from "../utils/eventState"
import { spotsLeft } from "../utils/formatEvent"
import { isEventOver } from "../utils/volunteerEvents"

/** What a volunteer's chip says about an event (Figma "Event-status-chip" types, plus a few of ours). */
export type EventChipKind =
  | "spots"
  | "open"
  | "not-eligible"
  | "full"
  | "closed"
  | "unavailable"
  | "registered"
  | "attended"
  | "completed"
  | "cancelled"

export interface EventChip {
  kind: EventChipKind
  label: string
}

// Figma "Event-status-chip": spots on bg/selected + text/brand, Not eligible red with an x,
// Full amber with an x, Completed grey with a wind icon, Registered green with a check,
// Attended solid green with a check-circle. Closed, Unavailable, Cancelled and Open are ours.
export const EVENT_CHIP_STYLES: Record<EventChipKind, { tone: StatusTone; icon: LucideIcon; className?: string }> = {
  spots: { tone: "brand", icon: UsersIcon },
  open: { tone: "brand", icon: UsersIcon },
  "not-eligible": { tone: "danger", icon: XIcon },
  full: { tone: "warning", icon: XIcon },
  closed: { tone: "neutral", icon: ClockIcon },
  unavailable: { tone: "neutral", icon: BanIcon },
  registered: { tone: "success", icon: CheckIcon },
  attended: { tone: "success", icon: CircleCheckIcon, className: "bg-success text-primary-foreground" },
  completed: { tone: "neutral", icon: WindIcon },
  cancelled: { tone: "neutral", icon: BanIcon },
}

export interface EventChipOptions {
  /** False for a pending or rejected volunteer, or one with no profile. */
  eligible: boolean
  /** The volunteer holds a spot. */
  registered?: boolean
  /** Staff marked the volunteer attended. */
  attended?: boolean
  /** The volunteer gave up their spot (their own registration is cancelled). */
  withdrawn?: boolean
  /** "detail" uses the longer footer wording ("39 spots available", "Event is fully registered"). */
  context?: "card" | "detail"
}

/**
 * The one chip a volunteer sees for an event, by precedence: a cancelled
 * event or a spot the volunteer gave up, then an event that is over, then their own registration, then
 * whether registration is possible at all, then whether they may register,
 * then spots left.
 */
export function eventChip(event: Event, now: number, options: EventChipOptions): EventChip {
  const detail = options.context === "detail"
  if (event.status === "cancelled") return { kind: "cancelled", label: "Cancelled" }
  if (options.withdrawn) return { kind: "cancelled", label: "Registration cancelled" }
  if (isEventOver(event, now)) {
    return options.registered && options.attended
      ? { kind: "attended", label: "Attended" }
      : { kind: "completed", label: "Completed" }
  }
  if (options.registered) return { kind: "registered", label: "Registered" }

  const { registration } = deriveEventState(event, now)
  if (registration === "unavailable") return { kind: "unavailable", label: "Unavailable" }
  if (registration === "closed") return { kind: "closed", label: "Registration closed" }
  if (registration === "full") return { kind: "full", label: detail ? "Event is fully registered" : "Full" }
  if (!options.eligible) return { kind: "not-eligible", label: "Not eligible" }

  const spots = spotsLeft(event)
  if (spots == null) return { kind: "open", label: "Open" }
  return { kind: "spots", label: `${spots} ${spots === 1 ? "spot" : "spots"}${detail ? " available" : ""}` }
}

export function EventStatusChip({
  chip,
  size,
  bare = false,
  className,
}: {
  chip: EventChip
  size?: StatusChipSize
  /** No pill behind it (Figma's completed card). */
  bare?: boolean
  className?: string
}) {
  const style = EVENT_CHIP_STYLES[chip.kind]
  return (
    <StatusChip
      tone={style.tone}
      size={size}
      icon={style.icon}
      className={cn(style.className, bare && "bg-transparent px-0", className)}
    >
      {chip.label}
    </StatusChip>
  )
}
