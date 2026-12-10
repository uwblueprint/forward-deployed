import type { Enums } from "@/lib/supabase/database.types"

import type { ReviewQueueLabel } from "./reviewQueue"

/** Who a blast goes to; the database's event_blasts_audience_check. */
export const BLAST_AUDIENCES = ["registered", "pending", "attended", "everyone"] as const
export type BlastAudience = (typeof BLAST_AUDIENCES)[number]

export function isBlastAudience(value: unknown): value is BlastAudience {
  return BLAST_AUDIENCES.some((audience) => audience === value)
}

type Recipient = {
  status: Enums<"registration_status">
  attendance_status: string | null
  /** Null when the volunteer has no email on file: they can't be sent anything. */
  email: string | null | undefined
}

/**
 * Whether a sign-up is in the audience, as event_blasts documents it:
 * registered holds a spot, pending waits for staff, attended was marked
 * attended, everyone is registered or waiting. Cancelled and rejected sign-ups
 * never get blasts.
 */
export function inBlastAudience(audience: BlastAudience, signUp: Pick<Recipient, "status" | "attendance_status">): boolean {
  switch (audience) {
    case "registered":
      return signUp.status === "registered"
    case "pending":
      return signUp.status === "pending"
    case "attended":
      return signUp.status === "registered" && signUp.attendance_status === "attended"
    case "everyone":
      return signUp.status === "registered" || signUp.status === "pending"
  }
}

/** The distinct addresses a blast to `audience` goes to. The server and the Send Blast dialog both count this way. */
export function blastRecipients(audience: BlastAudience, signUps: Recipient[]): string[] {
  const emails = new Set<string>()
  for (const signUp of signUps) {
    const email = signUp.email?.trim().toLowerCase()
    if (email && inBlastAudience(audience, signUp)) emails.add(email)
  }
  return [...emails]
}

/** "Registered volunteers", as the Blasts table writes the audience. */
export function blastAudienceLabel(audience: string, queue: ReviewQueueLabel): string {
  switch (audience) {
    case "registered":
      return "Registered volunteers"
    case "pending":
      return queue === "Waitlist" ? "Waitlisted volunteers" : "Volunteers pending review"
    case "attended":
      return "Attended volunteers"
    case "everyone":
      return queue === "Waitlist" ? "Registered and waitlisted" : "Registered and pending review"
    default:
      return audience
  }
}

/** "5 registered volunteers", for the To line before sending. */
export function blastRecipientsPhrase(audience: BlastAudience, count: number, queue: ReviewQueueLabel): string {
  const people = count === 1 ? "volunteer" : "volunteers"
  switch (audience) {
    case "registered":
      return `${count} registered ${people}`
    case "pending":
      return queue === "Waitlist" ? `${count} waitlisted ${people}` : `${count} ${people} pending review`
    case "attended":
      return `${count} ${people} who attended`
    case "everyone":
      return `${count} ${people}, registered or ${queue === "Waitlist" ? "waitlisted" : "pending review"}`
  }
}
