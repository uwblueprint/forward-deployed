import type { Event } from "@/lib/adapters/types"

export type ReviewQueueLabel = "Pending review" | "Waitlist"

/**
 * Sign-ups waiting for staff are one queue (status `pending`) with two ways
 * in. When the event requires approval everyone waits for review; otherwise
 * the only way to wait is a full event's waitlist.
 */
export function reviewQueueLabel(event: Pick<Event, "requires_approval">): ReviewQueueLabel {
  return event.requires_approval ? "Pending review" : "Waitlist"
}

/**
 * The Pending Review tab and its metric show while sign-ups can wait (approval
 * or a waitlist is on) or some still do after both were turned off.
 */
export function hasReviewQueue(event: Pick<Event, "requires_approval" | "waitlist_enabled">, pending: number): boolean {
  return event.requires_approval || event.waitlist_enabled || pending > 0
}

export type ReviewFailure = {
  reason: "full" | "role-full" | "not-pending" | "not-found" | "failed"
  name: string
  /** The role they asked for, to name it when it's the one that's full. */
  roleName?: string | null
}

/** Why one sign-up couldn't be reviewed, as a clause: "the event is full". */
export function reviewFailureText({ reason, roleName }: Pick<ReviewFailure, "reason" | "roleName">): string {
  switch (reason) {
    case "full":
      return "the event is full"
    case "role-full":
      return roleName ? `the ${roleName} role is full` : "their role is full"
    case "not-pending":
      return "someone already reviewed it, or they cancelled"
    case "not-found":
      return "the sign-up no longer exists"
    case "failed":
      return "something went wrong"
  }
}

/**
 * "Couldn't accept 2 of 5: Alex Johnson (the event is full); Sam Lee (the
 * Setup role is full)." Names everyone left waiting, with the reason for each.
 */
export function reviewFailureMessage(decision: "accept" | "reject", asked: number, failures: ReviewFailure[]): string {
  const verb = decision === "accept" ? "accept" : "reject"
  const list = failures.map((failure) => `${failure.name} (${reviewFailureText(failure)})`).join("; ")
  if (asked === 1) return `Couldn't ${verb} ${failures[0].name}: ${reviewFailureText(failures[0])}.`
  return `Couldn't ${verb} ${failures.length} of ${asked}: ${list}.`
}
