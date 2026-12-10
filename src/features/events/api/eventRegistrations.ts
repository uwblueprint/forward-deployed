import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { VolunteerWithUser } from "@/lib/adapters"
import type { Enums, Tables } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { RLS_VIOLATION } from "@/lib/pg-errors"
import { isStaffRole } from "@/lib/roles"

export type EventRegistration = Pick<
  Tables<"registrations">,
  | "id"
  | "event_id"
  | "status"
  | "attendance_status"
  | "hours"
  | "custom_responses"
  | "questions"
  | "created_at"
  | "updated_at"
> & {
  /** Null only if RLS hides the volunteer row. */
  volunteer: VolunteerWithUser | null
}

export type EventRegistrationsError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  /** Attendance only counts for registered volunteers at events that have started (hours = length x attended). */
  | { type: "attendance-not-allowed"; reason: "event-not-started" | "registration-cancelled" }
  | { type: "backend"; message: string }

export type EventRegistrationsResult<T> = Result<T, EventRegistrationsError>

export type EventRegistrationsFilter = {
  status?: Enums<"registration_status">
}

// Checked at runtime because the Server Action wrapper takes it straight from the client.
const filterSchema = z.object({
  status: z.enum(["registered", "cancelled"] satisfies Enums<"registration_status">[]).optional(),
})

// `questions` is the snapshot of what the volunteer was asked, so the answers keep their labels.
// `hours` is null unless staff changed it, which means the event's length.
const REGISTRATION_COLUMNS =
  "id, event_id, status, attendance_status, hours, custom_responses, questions, created_at, updated_at, volunteer:volunteers(*, user:users(first_name, last_name, email), availability:volunteer_availability(weekday, shift))"

function hasAnswers(registration: Pick<EventRegistration, "custom_responses">): boolean {
  const responses = registration.custom_responses
  return typeof responses === "object" && responses !== null && !Array.isArray(responses) && Object.keys(responses).length > 0
}

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager, matching the registrations RLS). Lists an
 * event's registrations, oldest first, each with the volunteer's shared
 * profile, name/email, attendance, and answers. A sign-up saved before
 * question snapshots existed is labelled with the organization's current
 * questions, the same rule the database's answer check uses. setAttendance
 * records attendance; hours are read here but not edited.
 *
 * Tenant isolation is the RLS's job (see "admin sees org A registrations
 * only" in supabase/tests/database/access_control.test.sql): another
 * organization's event reads as not found here, and its registrations are
 * never returned.
 */
export async function getEventRegistrations(
  eventId: string,
  filter: EventRegistrationsFilter = {}
): Promise<EventRegistrationsResult<EventRegistration[]>> {
  const parsedFilter = filterSchema.safeParse(filter ?? {})
  if (!parsedFilter.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsedFilter.error).fieldErrors } }
  }
  const { status } = parsedFilter.data

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  // A malformed id can't match any event; don't send it to Postgres as a uuid.
  // guid, not uuid: Postgres accepts ids that aren't RFC 4122 variants.
  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  // Separates "no registrations yet" from "no such event (or not yours)".
  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id")
    .eq("id", eventId)
    .maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/eventRegistrations", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }

  let query = supabase.from("registrations").select(REGISTRATION_COLUMNS).eq("event_id", eventId)
  if (status) query = query.eq("status", status)

  const { data, error } = await query.order("created_at")
  if (error) return { ok: false, error: backendError("events/eventRegistrations", error) }

  const unlabelled = data.some(
    (row) => Array.isArray(row.questions) && row.questions.length === 0 && hasAnswers(row)
  )
  if (!unlabelled) return { ok: true, data }

  const { data: current, error: fieldsError } = await supabase
    .from("custom_fields")
    .select("id, field_name, field_type, options, required")
    .eq("entity_type", "registration")
    .order("position")
    .order("id")
  if (fieldsError) return { ok: false, error: backendError("events/eventRegistrations", fieldsError) }
  return {
    ok: true,
    data: data.map((row) =>
      Array.isArray(row.questions) && row.questions.length === 0 && hasAnswers(row) ? { ...row, questions: current } : row
    ),
  }
}

export type AttendanceStatus = "attended" | "no_show"

const attendanceSchema = z.object({
  registrationId: z.guid(),
  // No null: the database refuses to clear recorded attendance.
  attendance: z.enum(["attended", "no_show"] satisfies AttendanceStatus[]),
})

// guard_registrations_update; the status filter rules out the cancelled case, so the start moved later.
const ATTENDANCE_RULE = "55000"

// Only attended sign-ups may carry hours (registrations_hours_only_when_attended),
// so a no-show drops any hours set earlier rather than failing.
function attendanceUpdate(attendance: AttendanceStatus) {
  return attendance === "no_show" ? { attendance_status: attendance, hours: null } : { attendance_status: attendance }
}

/**
 * Staff-only. Records or corrects a registration's attendance. Another
 * organization's registration is hidden by RLS and reads as not found.
 * Refused for cancelled registrations and events that haven't started,
 * since either would inflate the volunteer's hours.
 */
export async function setAttendance(
  registrationId: string,
  attendance: AttendanceStatus
): Promise<EventRegistrationsResult<EventRegistration>> {
  const parsed = attendanceSchema.safeParse({ registrationId, attendance })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  const { data: current, error: readError } = await supabase
    .from("registrations")
    .select("status, event:events(starts_at)")
    .eq("id", registrationId)
    .maybeSingle()
  if (readError) return { ok: false, error: backendError("events/eventRegistrations", readError) }
  if (!current?.event) return { ok: false, error: { type: "not-found" } }
  if (current.status === "cancelled") {
    return { ok: false, error: { type: "attendance-not-allowed", reason: "registration-cancelled" } }
  }
  if (new Date(current.event.starts_at).getTime() > Date.now()) {
    return { ok: false, error: { type: "attendance-not-allowed", reason: "event-not-started" } }
  }

  // Only while still registered, so a cancellation between the read and the write can't slip through.
  const { data, error } = await supabase
    .from("registrations")
    .update(attendanceUpdate(parsed.data.attendance))
    .eq("id", registrationId)
    .eq("status", "registered")
    .select(REGISTRATION_COLUMNS)
    .maybeSingle()
  if (error) {
    if (error.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
    if (error.code === ATTENDANCE_RULE) {
      return { ok: false, error: { type: "attendance-not-allowed", reason: "event-not-started" } }
    }
    return { ok: false, error: backendError("events/eventRegistrations", error) }
  }
  if (!data) {
    // Nothing matched: it was cancelled or removed after the read. Say which.
    const { data: after } = await supabase.from("registrations").select("status").eq("id", registrationId).maybeSingle()
    if (after?.status === "cancelled") {
      return { ok: false, error: { type: "attendance-not-allowed", reason: "registration-cancelled" } }
    }
    return { ok: false, error: { type: "not-found" } }
  }
  return { ok: true, data }
}

const bulkAttendanceSchema = z.object({
  eventId: z.guid(),
  // A page of the roster at most; the table selects within what it shows.
  registrationIds: z.array(z.guid()).min(1).max(500),
  attendance: z.enum(["attended", "no_show"] satisfies AttendanceStatus[]),
})

/**
 * Staff-only. Records the same attendance for several sign-ups of one event
 * (the roster's "selected" bar). Same rules as setAttendance: only once the
 * event has started, and only for volunteers still registered; anyone who
 * cancelled meanwhile is skipped, so `updated` can be lower than asked.
 */
export async function setAttendanceBulk(
  eventId: string,
  registrationIds: string[],
  attendance: AttendanceStatus
): Promise<EventRegistrationsResult<{ updated: number }>> {
  const parsed = bulkAttendanceSchema.safeParse({ eventId, registrationIds, attendance })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, starts_at")
    .eq("id", parsed.data.eventId)
    .maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/eventRegistrations", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }
  if (new Date(event.starts_at).getTime() > Date.now()) {
    return { ok: false, error: { type: "attendance-not-allowed", reason: "event-not-started" } }
  }

  const { data, error } = await supabase
    .from("registrations")
    .update(attendanceUpdate(parsed.data.attendance))
    .eq("event_id", parsed.data.eventId)
    .eq("status", "registered")
    .in("id", parsed.data.registrationIds)
    .select("id")
  if (error) {
    if (error.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
    if (error.code === ATTENDANCE_RULE) {
      return { ok: false, error: { type: "attendance-not-allowed", reason: "event-not-started" } }
    }
    return { ok: false, error: backendError("events/eventRegistrations", error) }
  }
  return { ok: true, data: { updated: data.length } }
}
