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
  | { type: "backend"; message: string }

export type AddVolunteerResult<T> = Result<T, AddVolunteerError>

/** One approved volunteer the Add Volunteer picker offers. */
export type VolunteerOption = { id: string; name: string; email: string | null }

export type AddVolunteerOptions = {
  /** Approved volunteers in the organization who aren't signed up for this event, by name. */
  volunteers: VolunteerOption[]
  /** The organization's registration questions, asked of the volunteer through staff. */
  questions: CustomField[]
}

// The API returns at most this many rows per request (max_rows in supabase/config.toml).
const PAGE_SIZE = 1000

// - 22023 invalid_parameter_value: the database's answer check refused an
//   answer (only if the questions changed after validateCustomFieldAnswers ran).
const INVALID_ANSWERS = "22023"

function mapWriteError(error: { code?: string; message: string }): AddVolunteerError {
  if (error.code === UNIQUE_VIOLATION) return { type: "already-registered" }
  // Adding never clears attendance, so a check violation is enforce_event_capacity.
  if (error.code === CHECK_VIOLATION) return { type: "full" }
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

  const [registered, questions] = await Promise.all([
    supabase.from("registrations").select("volunteer_id").eq("event_id", eventId).eq("status", "registered"),
    supabase.from("custom_fields").select("*").eq("entity_type", "registration").order("position").order("id"),
  ])
  const failed = registered.error ?? questions.error
  if (failed) return { ok: false, error: backendError("events/staffRegistrations", failed) }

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
      questions: questions.data ?? [],
    },
  }
}

const addSchema = z.object({ eventId: z.guid(), volunteerId: z.guid() })

/**
 * Signs an approved volunteer up for a published event. A volunteer with an
 * earlier sign-up (cancelled, rejected or waiting for review) is signed up on
 * that row, keeping the answers they gave then (as when a volunteer
 * re-registers themselves); for one waiting, that is accepting them. Anyone
 * else gets a new sign-up with the answers staff entered for them.
 */
export async function addVolunteerToEvent(
  eventId: string,
  volunteerId: string,
  responses: unknown = {}
): Promise<AddVolunteerResult<{ id: string }>> {
  const parsed = addSchema.safeParse({ eventId, volunteerId })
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
      .update({ status: "registered" })
      .eq("id", existing.id)
      .eq("status", existing.status)
      .select("id")
      .maybeSingle()
    if (error) return { ok: false, error: mapWriteError(error) }
    if (!data) return { ok: false, error: { type: "already-registered" } }
    return { ok: true, data }
  }

  const { data: fields, error: fieldsError } = await supabase
    .from("custom_fields")
    .select("*")
    .eq("entity_type", "registration")
  if (fieldsError) return { ok: false, error: backendError("events/staffRegistrations", fieldsError) }

  const validated = validateCustomFieldAnswers(fields ?? [], responses)
  if (!validated.ok) return { ok: false, error: { type: "validation", fieldErrors: validated.fieldErrors } }

  const { data, error } = await supabase
    .from("registrations")
    .insert({ event_id: eventId, volunteer_id: volunteerId, custom_responses: validated.data })
    .select("id")
    .single()
  if (error) return { ok: false, error: mapWriteError(error) }
  return { ok: true, data }
}
