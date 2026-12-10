import { z } from "zod"

import { getUserRole } from "@/features/auth"
import { CHECK_VIOLATION, RLS_VIOLATION } from "@/lib/pg-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"

import type { EventStatus } from "../utils/eventState"

export type RegistrationReviewError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  /** No such event or sign-up, or not in the caller's organization. */
  | { type: "not-found" }
  /** Accepting gives someone a spot, so only a published event takes it. */
  | { type: "event-closed"; status: EventStatus }
  | { type: "role-full" }
  | { type: "backend"; message: string }

export type RegistrationReviewResult<T> = Result<T, RegistrationReviewError>

export type ReviewDecision = "accept" | "reject"

/**
 * Why one sign-up couldn't be accepted or rejected:
 * - full: the event has no spot left (only accepted volunteers count);
 * - role-full: the role they chose has no spot left;
 * - not-pending: someone already reviewed it, or the volunteer cancelled;
 * - not-found: it no longer exists;
 * - failed: anything else (logged on the server).
 */
export type ReviewFailureReason = "full" | "role-full" | "not-pending" | "not-found" | "failed"

export type ReviewOutcome = {
  /** Reviewed as asked, oldest sign-up first. */
  reviewed: string[]
  failed: { id: string; reason: ReviewFailureReason }[]
}

async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }
  return { ok: true as const, supabase }
}

// The role isn't one of the sign-up's event's roles (registrations_role_fkey), or was just deleted.
const FOREIGN_KEY_VIOLATION = "23503"

// The database raises 23514 for a full event (enforce_event_capacity, "This event is full")
// and for a full role (enforce_role_spots, "This role is full").
function isRoleFull(error: { code?: string; message: string }): boolean {
  return error.code === CHECK_VIOLATION && /role/i.test(error.message)
}

const reviewSchema = z.object({
  eventId: z.guid(),
  // A page of the queue at most; the table selects within what it shows.
  registrationIds: z.array(z.guid()).min(1).max(500),
  decision: z.enum(["accept", "reject"]),
})

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager). Accepts (pending -> registered) or rejects
 * (pending -> rejected) sign-ups waiting for review or on the waitlist: one
 * queue, 20261209030000_registration_review.sql. The database stamps who
 * reviewed and when. Each sign-up is its own write, oldest first, so when the
 * event fills up part-way the earlier ones still get in and every refusal
 * comes back with its reason instead of failing the whole batch.
 */
export async function reviewRegistrations(
  eventId: string,
  registrationIds: string[],
  decision: ReviewDecision
): Promise<RegistrationReviewResult<ReviewOutcome>> {
  const parsed = reviewSchema.safeParse({ eventId, registrationIds, decision })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, status")
    .eq("id", parsed.data.eventId)
    .maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/registrationReview", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }
  if (decision === "accept" && event.status !== "published") {
    return { ok: false, error: { type: "event-closed", status: event.status } }
  }

  const ids = [...new Set(parsed.data.registrationIds)]
  const { data: rows, error: readError } = await supabase
    .from("registrations")
    .select("id, status, created_at")
    .eq("event_id", parsed.data.eventId)
    .in("id", ids)
    .order("created_at")
    .order("id")
  if (readError) return { ok: false, error: backendError("events/registrationReview", readError) }

  const outcome: ReviewOutcome = { reviewed: [], failed: [] }
  const found = new Set(rows.map((row) => row.id))
  for (const id of ids) if (!found.has(id)) outcome.failed.push({ id, reason: "not-found" })

  const nextStatus = decision === "accept" ? "registered" : "rejected"
  for (const row of rows) {
    if (row.status !== "pending") {
      outcome.failed.push({ id: row.id, reason: "not-pending" })
      continue
    }
    // Only while still pending, so two staff reviewing at once can't both act on it.
    const { data, error } = await supabase
      .from("registrations")
      .update({ status: nextStatus })
      .eq("id", row.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle()
    if (error) {
      if (error.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
      if (isRoleFull(error)) outcome.failed.push({ id: row.id, reason: "role-full" })
      else if (error.code === CHECK_VIOLATION) outcome.failed.push({ id: row.id, reason: "full" })
      else {
        backendError("events/registrationReview", error)
        outcome.failed.push({ id: row.id, reason: "failed" })
      }
      continue
    }
    if (!data) outcome.failed.push({ id: row.id, reason: "not-pending" })
    else outcome.reviewed.push(row.id)
  }
  return { ok: true, data: outcome }
}

const roleSchema = z.object({ registrationId: z.guid(), roleId: z.guid().nullable() })

/**
 * Staff-only. Moves a sign-up to another of its event's roles, or to no role
 * with null. A full role refuses (enforce_role_spots counts registered
 * volunteers only, so a sign-up still waiting can take any role). A role of
 * another event is refused by the database's foreign key and reads as not
 * found.
 */
export async function setRegistrationRole(
  registrationId: string,
  roleId: string | null
): Promise<RegistrationReviewResult<{ id: string; role_id: string | null }>> {
  const parsed = roleSchema.safeParse({ registrationId, roleId })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  const { data, error } = await supabase
    .from("registrations")
    .update({ role_id: parsed.data.roleId })
    .eq("id", parsed.data.registrationId)
    .select("id, role_id")
    .maybeSingle()
  if (error) {
    if (error.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
    if (isRoleFull(error)) return { ok: false, error: { type: "role-full" } }
    if (error.code === FOREIGN_KEY_VIOLATION) return { ok: false, error: { type: "not-found" } }
    return { ok: false, error: backendError("events/registrationReview", error) }
  }
  if (!data) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data }
}
