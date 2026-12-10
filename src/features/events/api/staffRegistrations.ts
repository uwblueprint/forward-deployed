import { z } from "zod"

import { getUserRole } from "@/features/auth"
import { validateCustomFieldAnswers, type CustomField } from "@/lib/customFieldAnswers"
import { fullName } from "@/lib/format"
import { CHECK_VIOLATION, RLS_VIOLATION, UNIQUE_VIOLATION } from "@/lib/pg-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"

import type { EventStatus } from "../utils/eventState"

export type AddVolunteerError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  /** No such event, or not in the caller's organization. */
  | { type: "not-found" }
  /** Only published events take sign-ups; drafts are hidden and the other two are final. */
  | { type: "event-closed"; status: EventStatus }
  | { type: "volunteer-not-found" }
  /** Only approved volunteers can be signed up, as on the volunteer side. */
  | { type: "not-approved" }
  | { type: "already-registered" }
  | { type: "full" }
  /** The role chosen for them has no spot left. */
  | { type: "role-full" }
  /** The role isn't one of this event's (it may have just been removed). */
  | { type: "role-not-found" }
  /**
   * The event asks a required file question. Only the volunteer can upload to
   * their own folder, so staff can't answer it for them.
   */
  | { type: "file-required"; question: string }
  | { type: "backend"; message: string }

export type AddVolunteerResult<T> = Result<T, AddVolunteerError>

/** One approved volunteer the Add Volunteer picker offers. */
export type VolunteerOption = { id: string; name: string; email: string | null }

/** One of the event's roles, with how many registered volunteers hold it. */
export type RoleOption = { id: string; name: string; spots: number | null; filled: number }

export type AddVolunteerOptions = {
  /** Approved volunteers in the organization who aren't signed up for this event, by name. */
  volunteers: VolunteerOption[]
  /**
   * The questions this sign-up answers: the organization's registration
   * questions, then the event's own, each in order (as the database asks them).
   * File questions are included so the dialog can explain they can't be answered by staff.
   */
  questions: CustomField[]
  /** The event's roles, in order; empty when it has none. */
  roles: RoleOption[]
}

// The API returns at most this many rows per request (max_rows in supabase/config.toml).
const PAGE_SIZE = 1000

// - 22023 invalid_parameter_value: the database's answer check refused an
//   answer (only if the questions changed after validateCustomFieldAnswers ran).
const INVALID_ANSWERS = "22023"
// - 23503 foreign_key_violation: the role isn't one of the event's (registrations_role_fkey).
const FOREIGN_KEY_VIOLATION = "23503"

function mapWriteError(error: { code?: string; message: string }): AddVolunteerError {
  if (error.code === UNIQUE_VIOLATION) return { type: "already-registered" }
  // Adding never clears attendance, so a check violation is enforce_role_spots
  // ("This role is full") or enforce_event_capacity ("This event is full").
  if (error.code === CHECK_VIOLATION) return /role/i.test(error.message) ? { type: "role-full" } : { type: "full" }
  if (error.code === FOREIGN_KEY_VIOLATION) return { type: "role-not-found" }
  if (error.code === RLS_VIOLATION) return { type: "forbidden" }
  if (error.code === INVALID_ANSWERS) return { type: "validation", fieldErrors: { answers: [error.message] } }
  return backendError("events/staffRegistrations", error)
}

async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }
  return { ok: true as const, supabase }
}

type Supabase = Extract<Awaited<ReturnType<typeof staffSession>>, { ok: true }>["supabase"]

/**
 * The registration questions one event's sign-up answers: the organization's
 * own (event_id null) first, then the event's, each by position, the order
 * private.check_answers snapshots them in. Never another event's questions.
 */
async function registrationQuestionsFor(supabase: Supabase, eventId: string) {
  const [shared, own] = await Promise.all([
    supabase.from("custom_fields").select("*").eq("entity_type", "registration").is("event_id", null).order("position").order("id"),
    supabase.from("custom_fields").select("*").eq("entity_type", "registration").eq("event_id", eventId).order("position").order("id"),
  ])
  const error = shared.error ?? own.error
  if (error) return { ok: false as const, error }
  return { ok: true as const, data: [...(shared.data ?? []), ...(own.data ?? [])] }
}

/** The first required question only the volunteer can answer (a file upload), if any. */
export function requiredFileQuestion(questions: Pick<CustomField, "field_type" | "required" | "field_name">[]) {
  return questions.find((question) => question.field_type === "file" && question.required) ?? null
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager). Staff sign volunteers up when they call or
 * text a coordinator, or turn up on the day. The registrations insert policy
 * already lets staff register anyone in their organization for any of its
 * events ("registrations: approved volunteers or staff create",
 * supabase/migrations/20261104002935_access_control.sql), and staff may move
 * a cancelled sign-up back to registered (the staff branch of the update
 * policy, 20261106020742_registration_rules.sql). Staff sign-ups skip approval
 * and the waitlist (route_registration lets staff through,
 * 20261209030000_registration_review.sql). The app narrows that to
 * approved volunteers and published events. Capacity still applies to staff:
 * enforce_event_capacity is the single source of truth. The registration
 * deadline and the start time don't, so walk-ins can be added and marked
 * attended.
 */
export async function getVolunteersToAdd(eventId: string): Promise<AddVolunteerResult<AddVolunteerOptions>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const { data: event, error: eventError } = await supabase.from("events").select("id").eq("id", eventId).maybeSingle()
  if (eventError) return { ok: false, error: backendError("events/staffRegistrations", eventError) }
  if (!event) return { ok: false, error: { type: "not-found" } }

  const [registered, questions, roles] = await Promise.all([
    supabase.from("registrations").select("volunteer_id").eq("event_id", eventId).eq("status", "registered"),
    registrationQuestionsFor(supabase, eventId),
    supabase
      .from("event_roles")
      .select("id, name, spots, role_registration_count")
      .eq("event_id", eventId)
      .order("position")
      .order("name"),
  ])
  const failed = registered.error ?? (questions.ok ? null : questions.error) ?? roles.error
  if (failed || !questions.ok) return { ok: false, error: backendError("events/staffRegistrations", failed) }

  // Read every page: stopping at the first would quietly leave people out of the picker.
  const volunteers: VolunteerOption[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: rows, error } = await supabase
      .from("volunteers")
      .select("id, user:users(first_name, last_name, email)")
      .eq("status", "approved")
      .order("id")
      .range(from, from + PAGE_SIZE - 1)
    if (error) return { ok: false, error: backendError("events/staffRegistrations", error) }
    for (const row of rows) {
      volunteers.push({ id: row.id, name: fullName(row.user) || row.user?.email || "Unnamed volunteer", email: row.user?.email ?? null })
    }
    if (rows.length < PAGE_SIZE) break
  }

  const taken = new Set((registered.data ?? []).map((row) => row.volunteer_id))
  return {
    ok: true,
    data: {
      volunteers: volunteers
        .filter((volunteer) => !taken.has(volunteer.id))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
      questions: questions.data,
      roles: (roles.data ?? []).map((role) => ({
        id: role.id,
        name: role.name,
        spots: role.spots,
        filled: role.role_registration_count ?? 0,
      })),
    },
  }
}

const addSchema = z.object({ eventId: z.guid(), volunteerId: z.guid(), roleId: z.guid().nullable() })

/**
 * Signs an approved volunteer up for a published event. A volunteer with an
 * earlier sign-up (cancelled, rejected or waiting for review) is signed up on
 * that row, keeping the answers they gave then (as when a volunteer
 * re-registers themselves); for one waiting, that is accepting them. Anyone
 * else gets a new sign-up with the answers staff entered for them, which
 * can't happen when the event asks a required file question. With `roleId`
 * the sign-up takes that role (a full role refuses); without it, an earlier
 * sign-up keeps its role.
 */
export async function addVolunteerToEvent(
  eventId: string,
  volunteerId: string,
  responses: unknown = {},
  roleId: string | null = null
): Promise<AddVolunteerResult<{ id: string }>> {
  const parsed = addSchema.safeParse({ eventId, volunteerId, roleId })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  const [eventRead, volunteerRead, existingRead] = await Promise.all([
    supabase.from("events").select("id, status").eq("id", eventId).maybeSingle(),
    supabase.from("volunteers").select("id, status").eq("id", volunteerId).maybeSingle(),
    supabase.from("registrations").select("id, status").eq("event_id", eventId).eq("volunteer_id", volunteerId).maybeSingle(),
  ])
  const readError = eventRead.error ?? volunteerRead.error ?? existingRead.error
  if (readError) return { ok: false, error: backendError("events/staffRegistrations", readError) }

  const event = eventRead.data
  if (!event) return { ok: false, error: { type: "not-found" } }
  if (event.status !== "published") return { ok: false, error: { type: "event-closed", status: event.status } }
  if (!volunteerRead.data) return { ok: false, error: { type: "volunteer-not-found" } }
  if (volunteerRead.data.status !== "approved") return { ok: false, error: { type: "not-approved" } }

  const existing = existingRead.data
  if (existing?.status === "registered") return { ok: false, error: { type: "already-registered" } }

  if (existing) {
    // Only while unchanged since the read, so two staff adding at once can't both "succeed".
    const { data, error } = await supabase
      .from("registrations")
      .update(roleId ? { status: "registered", role_id: roleId } : { status: "registered" })
      .eq("id", existing.id)
      .eq("status", existing.status)
      .select("id")
      .maybeSingle()
    if (error) return { ok: false, error: mapWriteError(error) }
    if (!data) return { ok: false, error: { type: "already-registered" } }
    return { ok: true, data }
  }

  const fields = await registrationQuestionsFor(supabase, eventId)
  if (!fields.ok) return { ok: false, error: backendError("events/staffRegistrations", fields.error) }

  const fileQuestion = requiredFileQuestion(fields.data)
  if (fileQuestion) return { ok: false, error: { type: "file-required", question: fileQuestion.field_name } }

  const validated = validateCustomFieldAnswers(fields.data, responses)
  if (!validated.ok) return { ok: false, error: { type: "validation", fieldErrors: validated.fieldErrors } }

  const { data, error } = await supabase
    .from("registrations")
    .insert({
      event_id: eventId,
      volunteer_id: volunteerId,
      custom_responses: validated.data,
      ...(roleId && { role_id: roleId }),
    })
    .select("id")
    .single()
  if (error) return { ok: false, error: mapWriteError(error) }
  return { ok: true, data }
}
