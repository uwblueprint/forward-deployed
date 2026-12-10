import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { getSession } from "@/lib/supabase/session"
import type { Database, Enums, Json } from "@/lib/supabase/database.types"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { CHECK_VIOLATION, RLS_VIOLATION, UNIQUE_VIOLATION } from "@/lib/pg-errors"
import { isUploadPath, storedFile } from "@/lib/uploads"

import {
  REGISTRATION_FILE_MAX_BYTES,
  fileAnswerPaths,
  isRegistrationFileType,
  orderRegistrationQuestions,
  validateRegistrationAnswers,
} from "../utils/registrationQuestions"

export type EventRegistrationError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "event-not-found" }
  | { type: "already-registered" }
  /** They already asked and are waiting for staff (in review, or on the waitlist). */
  | { type: "already-pending" }
  /** Staff turned their sign-up down; it can't be sent again. */
  | { type: "rejected" }
  | { type: "full" }
  /** The role they picked has no spots left. */
  | { type: "role-full" }
  /** The event has a waiver and they haven't uploaded a signed copy. */
  | { type: "waiver-required" }
  | { type: "not-eligible" }
  | { type: "backend"; message: string }

export type EventCancellationError =
  | { type: "unauthenticated" }
  | { type: "not-found" }
  | { type: "not-eligible" }
  /** Attendance is already recorded for this signup, so it can't be cancelled. */
  | { type: "attendance-recorded" }
  | { type: "backend"; message: string }

export type EventRegistrationResult<T> = Result<T, EventRegistrationError>

export type EventCancellationResult<T> = Result<T, EventCancellationError>

/** Where a sign-up landed: a spot ("registered"), or waiting for staff ("pending"). */
export interface RegistrationOutcome {
  id: string
  status: Enums<"registration_status">
}

/** What signing up sends besides the answers. */
export interface RegistrationExtras {
  /** One of the event's roles; required when the event has any. */
  roleId?: string | null
  /** The signed waiver just uploaded to the signed-waivers bucket, when the event has a waiver. */
  signedWaiver?: { path: string; fileName: string; fileSize: number } | null
}

// Postgres SQLSTATEs the registrations RLS/triggers can raise here (see
// supabase/migrations/20261027220355_create_tables.sql,
// .../20261104002935_access_control.sql, .../20261106020742_registration_rules.sql,
// .../20261209030000_registration_review.sql and .../20261210070000_event_roles_and_documents.sql):
// - 23505 unique_violation: a (event_id, volunteer_id) row already exists -
//   re-registering updates that row's status instead of inserting again.
// - 23514 check_violation: enforce_event_capacity found the event full, or
//   enforce_role_spots found the role full ("This role is full"); when
//   cancelling, the attendance rule refused because attendance is already recorded.
// - 55000 object_not_in_prerequisite_state: the same attendance rule, raised
//   by guard_registrations_update when staff cancel the signup.
// - 42501 insufficient_privilege: the RLS check failed - not an approved
//   volunteer, the event isn't open (not published / started / past its
//   registration deadline), or (for cancellation) attendance was already
//   recorded or the event is completed; or route_registration refused a
//   volunteer changing a rejected or pending signup.
// - 22023 invalid_parameter_value: the database's answer check refused an
//   answer. It applies the same rules as validateRegistrationAnswers, so this
//   only happens if the event's questions changed in between.
const CAPACITY_VIOLATION = CHECK_VIOLATION
const INVALID_ANSWERS = "22023"
const PREREQUISITE_STATE = "55000"

type Row = { id: string }
type Supabase = SupabaseClient<Database>

function mapWriteError(error: { code?: string; message: string }): EventRegistrationError {
  if (error.code === UNIQUE_VIOLATION) return { type: "already-registered" }
  if (error.code === CAPACITY_VIOLATION) {
    return /role is full/i.test(error.message) ? { type: "role-full" } : { type: "full" }
  }
  if (error.code === RLS_VIOLATION) return { type: "not-eligible" }
  if (error.code === INVALID_ANSWERS) return { type: "validation", fieldErrors: { answers: [error.message] } }
  return backendError("events/registrations", error)
}

const extrasSchema = z.object({
  roleId: z.guid().nullish(),
  signedWaiver: z
    .object({
      path: z.string().min(1),
      fileName: z.string().trim().min(1).max(255),
      fileSize: z.number().int().positive().max(REGISTRATION_FILE_MAX_BYTES),
    })
    .nullish(),
})

/**
 * Removes uploads a failed sign-up leaves behind, so nothing stays stored
 * that no registration names. Only paths in the volunteer's own folder, and
 * the bucket's policy refuses anything a registration or waiver already names.
 */
async function discardUploads(supabase: Supabase, volunteerId: string, answers: string[], waiver: string | null) {
  const own = (paths: (string | null)[]) => paths.filter((path): path is string => isUploadPath(path, volunteerId))
  const removals = [
    own(answers).length > 0 ? supabase.storage.from("registration-files").remove(own(answers)) : null,
    own([waiver]).length > 0 ? supabase.storage.from("signed-waivers").remove(own([waiver])) : null,
  ]
  // Best effort: the sign-up already failed, and a stray file harms nothing.
  await Promise.allSettled(removals)
}

/** The upload is in storage and is what the form allows (storage's own size and type, not the browser's word). */
async function isAcceptableUpload(supabase: Supabase, bucket: "registration-files" | "signed-waivers", path: string) {
  const file = await storedFile(supabase, bucket, path)
  return file !== null && file.size <= REGISTRATION_FILE_MAX_BYTES && isRegistrationFileType(file.contentType)
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Registering is self-service only: the caller always registers their own
 * volunteer_id, never one supplied by input. Cancelling is by registration
 * id: a volunteer can cancel only their own (RLS), and staff can cancel any
 * signup in their organization, since volunteers call or text a coordinator
 * to drop out. The database records staff cancellations in the audit log.
 *
 * Eligibility (approved volunteer, open event), duplicate prevention,
 * capacity, role spots, and whether a sign-up waits for staff (the event
 * requires approval, or it is full with a waitlist) are decided by the
 * database: the RLS policies and the row-locked triggers are the single
 * atomic source of truth (see supabase/tests/concurrency.sh). This function
 * resolves the caller's volunteer_id, checks what the form sends (answers to
 * the organization's and the event's questions, the role, the signed waiver),
 * records the signed waiver, and translates the database's outcome into a
 * typed result. A sign-up that fails removes the files it uploaded.
 */
export async function registerForEvent(
  eventId: string,
  responses: unknown = {},
  extras: RegistrationExtras = {}
): Promise<EventRegistrationResult<RegistrationOutcome>> {
  const { supabase, user } = await getSession()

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

  const volunteerId = volunteer.id
  const parsedExtras = extrasSchema.safeParse(extras ?? {})
  const signedWaiver = parsedExtras.success ? (parsedExtras.data.signedWaiver ?? null) : null
  const waiverUpload = signedWaiver?.path ?? null

  async function fail(error: EventRegistrationError, answerPaths: string[] = []) {
    await discardUploads(supabase, volunteerId, answerPaths, waiverUpload)
    return { ok: false as const, error }
  }

  if (!parsedExtras.success) {
    return fail({ type: "validation", fieldErrors: z.flattenError(parsedExtras.error).fieldErrors })
  }
  const roleId = parsedExtras.data.roleId ?? null

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("organization_id, waiver_path")
    .eq("id", eventId)
    .maybeSingle()

  if (eventError) {
    return fail(backendError("events/registrations", eventError))
  }
  if (!event) {
    return fail({ type: "event-not-found" })
  }

  const { data: existing, error: existingError } = await supabase
    .from("registrations")
    .select("id, status")
    .eq("event_id", eventId)
    .eq("volunteer_id", volunteer.id)
    .maybeSingle()

  if (existingError) {
    return fail(backendError("events/registrations", existingError))
  }
  if (existing?.status === "registered") return fail({ type: "already-registered" })
  if (existing?.status === "pending") return fail({ type: "already-pending" })
  if (existing?.status === "rejected") return fail({ type: "rejected" })

  // Answers and the role are only checked (and saved) for a new row:
  // re-registering never writes them (a volunteer can't change either
  // afterwards; guard_registrations_update), so a returning volunteer isn't asked again.
  let answers: Record<string, Json> = {}
  let answerPaths: string[] = []
  if (!existing) {
    const [fieldsResult, rolesResult] = await Promise.all([
      supabase
        .from("custom_fields")
        .select("*")
        .eq("organization_id", event.organization_id)
        .eq("entity_type", "registration")
        .or(`event_id.is.null,event_id.eq.${eventId}`),
      supabase.from("event_roles").select("id").eq("event_id", eventId),
    ])
    const readError = fieldsResult.error ?? rolesResult.error
    if (readError) return fail(backendError("events/registrations", readError))

    const questions = orderRegistrationQuestions(fieldsResult.data ?? [])
    // Uploads named here are this sign-up's, whatever else is wrong with it.
    answerPaths = fileAnswerPaths(questions, responses).filter((path) => isUploadPath(path, volunteerId))
    const validated = validateRegistrationAnswers(questions, responses, volunteerId)
    if (!validated.ok) {
      return fail({ type: "validation", fieldErrors: validated.fieldErrors }, answerPaths)
    }
    answers = validated.data

    const fileErrors: Record<string, string[]> = {}
    for (const question of questions.filter((field) => field.field_type === "file")) {
      const path = answers[question.id]
      if (typeof path === "string" && !(await isAcceptableUpload(supabase, "registration-files", path))) {
        fileErrors[question.id] = ["Upload the file again: it didn't arrive, or isn't a PDF or image of 5 MB or less."]
      }
    }
    if (Object.keys(fileErrors).length > 0) {
      return fail({ type: "validation", fieldErrors: fileErrors }, answerPaths)
    }

    const roleIds = (rolesResult.data ?? []).map((role) => role.id)
    if (roleIds.length > 0 && (!roleId || !roleIds.includes(roleId))) {
      return fail({ type: "validation", fieldErrors: { roleId: ["Choose a role"] } }, answerPaths)
    }
  }

  // The app asks for a signed waiver whenever there is one to sign; the
  // database records it but doesn't require it.
  let waiverPath = event.waiver_path
  if (!waiverPath) {
    const { data: organization, error } = await supabase
      .from("organizations")
      .select("waiver_path")
      .eq("id", event.organization_id)
      .maybeSingle()
    if (error) return fail(backendError("events/registrations", error), answerPaths)
    waiverPath = organization?.waiver_path ?? null
  }
  let waiverRecorded = false
  if (waiverPath) {
    const { data: signed, error } = await supabase
      .from("signed_waivers")
      .select("id")
      .eq("volunteer_id", volunteerId)
      .eq("event_id", eventId)
      .limit(1)
    if (error) return fail(backendError("events/registrations", error), answerPaths)

    if ((signed?.length ?? 0) === 0) {
      if (
        !signedWaiver ||
        !isUploadPath(signedWaiver.path, volunteerId) ||
        !(await isAcceptableUpload(supabase, "signed-waivers", signedWaiver.path))
      ) {
        return fail({ type: "waiver-required" }, answerPaths)
      }
      const { error: waiverError } = await supabase.from("signed_waivers").insert({
        volunteer_id: volunteerId,
        event_id: eventId,
        storage_path: signedWaiver.path,
        file_name: signedWaiver.fileName,
        file_size: signedWaiver.fileSize,
      })
      if (waiverError) {
        return fail(
          waiverError.code === RLS_VIOLATION ? { type: "not-eligible" } : backendError("events/registrations", waiverError),
          answerPaths
        )
      }
      // Signed is signed: the copy stays on record even if the sign-up below fails.
      waiverRecorded = true
    }
  }

  async function failAfterWaiver(error: EventRegistrationError) {
    await discardUploads(supabase, volunteerId, answerPaths, waiverRecorded ? null : waiverUpload)
    return { ok: false as const, error }
  }

  if (existing) {
    // Re-registering: only the status moves. The database decides whether it
    // lands as a spot or waits for staff, like a new sign-up.
    const { data, error } = await supabase
      .from("registrations")
      .update({ status: "registered" })
      .eq("id", existing.id)
      .select("id, status")
      .single()

    if (error) return failAfterWaiver(mapWriteError(error))
    return { ok: true, data }
  }

  const { data, error } = await supabase
    .from("registrations")
    .insert({ event_id: eventId, volunteer_id: volunteer.id, custom_responses: answers, role_id: roleId })
    .select("id, status")
    .single()

  if (error) return failAfterWaiver(mapWriteError(error))
  return { ok: true, data }
}

/** Gives up a spot, or withdraws a sign-up that is waiting for staff. */
export async function cancelRegistration(registrationId: string): Promise<EventCancellationResult<Row>> {
  const { supabase, user } = await getSession()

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
