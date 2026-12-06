import { createServerSupabaseClient } from "@/lib/supabase/server"
import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"
import { backendError } from "@/lib/server-errors"

export type EventRegistrationError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "event-not-found" }
  | { type: "already-registered" }
  | { type: "full" }
  | { type: "not-eligible" }
  | { type: "backend"; message: string }

export type EventCancellationError =
  | { type: "unauthenticated" }
  | { type: "not-found" }
  | { type: "not-eligible" }
  /** Attendance is already recorded for this signup, so it can't be cancelled. */
  | { type: "attendance-recorded" }
  | { type: "backend"; message: string }

export type EventRegistrationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: EventRegistrationError }

export type EventCancellationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: EventCancellationError }

// Postgres SQLSTATEs the registrations RLS/triggers can raise here (see
// supabase/migrations/20261027220355_create_tables.sql,
// .../20261104002935_access_control.sql, and .../20261106020742_registration_rules.sql):
// - 23505 unique_violation: a (event_id, volunteer_id) row already exists -
//   re-registering updates that row's status instead of inserting again.
// - 23514 check_violation: enforce_event_capacity found the event full; when
//   cancelling, registrations_no_attendance_when_cancelled refused because
//   attendance is already recorded (.../20261124040000_event_status_and_attendance_rules.sql).
// - 55000 object_not_in_prerequisite_state: the same attendance rule, raised
//   by guard_registrations_update when staff cancel the signup.
// - 42501 insufficient_privilege: the RLS check failed - not an approved
//   volunteer, the event isn't open (not published / started / past its
//   registration deadline), or (for cancellation) attendance was already
//   recorded or the event is completed.
// - 22023 invalid_parameter_value: the database's answer check
//   (.../20261111034139_org_config.sql) refused an answer. It applies the
//   same rules as validateCustomFieldAnswers, so this only happens if the
//   event's questions changed in between.
const UNIQUE_VIOLATION = "23505"
const CAPACITY_VIOLATION = "23514"
const RLS_VIOLATION = "42501"
const INVALID_ANSWERS = "22023"
const PREREQUISITE_STATE = "55000"

type Row = { id: string }

function mapWriteError(error: { code?: string; message: string }): EventRegistrationError {
  if (error.code === UNIQUE_VIOLATION) return { type: "already-registered" }
  if (error.code === CAPACITY_VIOLATION) return { type: "full" }
  if (error.code === RLS_VIOLATION) return { type: "not-eligible" }
  if (error.code === INVALID_ANSWERS) return { type: "validation", fieldErrors: { answers: [error.message] } }
  return backendError("events/registrations", error)
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Registering is self-service only: the caller always registers their own
 * volunteer_id, never one supplied by input. Cancelling is by registration
 * id: a volunteer can cancel only their own (RLS), and staff can cancel any
 * signup in their organization, since volunteers call or text a coordinator
 * to drop out. The database records staff cancellations in the audit log. Eligibility (approved
 * volunteer, open event), duplicate prevention, and capacity are not
 * re-checked here - the RLS policies and the row-locked
 * `enforce_event_capacity` trigger are the single atomic source of truth
 * (see supabase/tests/concurrency.sh for the race this guarantees against).
 * This function only resolves the caller's volunteer_id, validates
 * organization-configured registration questions (new registrations only -
 * re-registering keeps the original answers), and translates the
 * database's outcome into a typed result.
 *
 * No registration frontend wiring here - that's a later ticket.
 */
export async function registerForEvent(
  eventId: string,
  responses: unknown = {}
): Promise<EventRegistrationResult<Row>> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data: volunteer, error: volunteerError } = await supabase
    .from("volunteers")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle()

  if (volunteerError) {
    return { ok: false, error: backendError("events/registrations", volunteerError) }
  }
  if (!volunteer) {
    return { ok: false, error: { type: "no-profile" } }
  }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("organization_id")
    .eq("id", eventId)
    .maybeSingle()

  if (eventError) {
    return { ok: false, error: backendError("events/registrations", eventError) }
  }
  if (!event) {
    return { ok: false, error: { type: "event-not-found" } }
  }

  const { data: existing, error: existingError } = await supabase
    .from("registrations")
    .select("id, status")
    .eq("event_id", eventId)
    .eq("volunteer_id", volunteer.id)
    .maybeSingle()

  if (existingError) {
    return { ok: false, error: backendError("events/registrations", existingError) }
  }

  if (existing) {
    if (existing.status === "registered") {
      return { ok: false, error: { type: "already-registered" } }
    }

    // Re-registering: only the status moves back to "registered" - a
    // volunteer can never change custom_responses themselves
    // (guard_registrations_update), so this round's answers aren't written.
    const { data, error } = await supabase
      .from("registrations")
      .update({ status: "registered" })
      .eq("id", existing.id)
      .select("id")
      .single()

    if (error) {
      return { ok: false, error: mapWriteError(error) }
    }
    return { ok: true, data }
  }

  // Answers are only checked (and saved) for a new row: re-registering never
  // writes them (above), so a returning volunteer isn't asked again.
  const { data: fields, error: fieldsError } = await supabase
    .from("custom_fields")
    .select("*")
    .eq("organization_id", event.organization_id)
    .eq("entity_type", "registration")

  if (fieldsError) {
    return { ok: false, error: backendError("events/registrations", fieldsError) }
  }

  const validated = validateCustomFieldAnswers(fields ?? [], responses)
  if (!validated.ok) {
    return { ok: false, error: { type: "validation", fieldErrors: validated.fieldErrors } }
  }

  const { data, error } = await supabase
    .from("registrations")
    .insert({ event_id: eventId, volunteer_id: volunteer.id, custom_responses: validated.data })
    .select("id")
    .single()

  if (error) {
    return { ok: false, error: mapWriteError(error) }
  }
  return { ok: true, data }
}

export async function cancelRegistration(registrationId: string): Promise<EventCancellationResult<Row>> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data, error } = await supabase
    .from("registrations")
    .update({ status: "cancelled" })
    .eq("id", registrationId)
    .select("id")
    .maybeSingle()

  if (error) {
    // Cancelling never adds a row, so a check violation here is the attendance rule, not capacity.
    if (error.code === CAPACITY_VIOLATION || error.code === PREREQUISITE_STATE) {
      return { ok: false, error: { type: "attendance-recorded" } }
    }
    if (error.code === RLS_VIOLATION) {
      return { ok: false, error: { type: "not-eligible" } }
    }
    return { ok: false, error: backendError("events/registrations", error) }
  }
  if (!data) {
    return { ok: false, error: { type: "not-found" } }
  }
  return { ok: true, data }
}
