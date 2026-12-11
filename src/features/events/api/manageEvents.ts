import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { eventRepo, type Event } from "@/lib/adapters"
import type { Database } from "@/lib/supabase/database.types"

import {
  capacityBelowRegisteredError,
  eventCreateExtrasSchema,
  eventDateErrors,
  eventSchema,
  eventUpdateExtrasSchema,
  eventUpdateSchema,
  type EventDocumentDraft,
} from "../schemas/eventSchema"
import { repeatProblem } from "../utils/eventSeries"
import { insertEventDocuments, syncEventDocuments, type CheckedUpload } from "./eventDocuments"
import { checkUploadedFile, removeUnusedFiles } from "./eventFiles"
import { insertEventQuestions, syncEventQuestions } from "./eventQuestions"
import { insertEventRoles, syncEventRoles } from "./eventRoles"
import { createSeriesEvents } from "./eventSeries"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { CHECK_VIOLATION, RLS_VIOLATION } from "@/lib/pg-errors"
import { requireStaffMembership } from "@/lib/staff-session"

const CONTEXT = "events/manageEvents"

export type EventMutationError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type EventMutationResult<T> = Result<T, EventMutationError>

/** The parts of an event saved after its own row: questions, roles and documents. */
export type EventPart = "questions" | "roles" | "documents"

/**
 * A saved event. `unsavedParts` lists the parts that failed after the event
 * itself was saved (it is left out when everything saved), so the form can
 * say what to add again.
 */
export type SavedEvent = Event & { unsavedParts?: EventPart[] }

// 42501 insufficient_privilege: the events RLS rejected the write (not staff,
// or not the caller's organization). The date and capacity checks are
// validated first, so a 23514 check_violation here means a concurrent change:
// someone signed up between the capacity check and the save (see
// capacityRefusal), or another edit moved the stored dates, which falls
// through as a backend error.
function mapWriteError(error: unknown): EventMutationError {
  const { code } = (error ?? {}) as { code?: string }
  if (code === RLS_VIOLATION) return { type: "forbidden" }
  return backendError(CONTEXT, error)
}

/**
 * The database refuses a capacity below the volunteers already registered
 * (guard_event_capacity, 23514). When a save that lowered the capacity hits
 * that, the count is read again so the field says how many are registered
 * now. Null when that isn't what happened.
 */
async function capacityRefusal(
  id: string,
  capacity: number | null | undefined,
  error: unknown
): Promise<EventMutationError | null> {
  if (capacity == null || (error as { code?: string } | null)?.code !== CHECK_VIOLATION) return null
  const fresh = await eventRepo.getById(id).catch(() => null)
  const problem = fresh ? capacityBelowRegisteredError(capacity, fresh) : null
  return problem ? { type: "validation", fieldErrors: { capacity: [problem] } } : null
}

function mergeErrors(...results: z.ZodSafeParseResult<unknown>[]): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  for (const result of results) {
    if (result.success) continue
    const fieldErrors = z.flattenError(result.error).fieldErrors as Record<string, string[] | undefined>
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.length) errors[field] = [...(errors[field] ?? []), ...messages]
    }
  }
  return errors
}

type FileFields = { cover_image_path?: string | null; waiver_path?: string | null }

/**
 * Checks the cover and waiver paths that are new (not already the event's)
 * and each newly uploaded document. Returns field errors, or the documents
 * ready to attach. Throws on a backend error.
 */
async function checkFiles(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  fields: FileFields,
  current: FileFields,
  documents: EventDocumentDraft[]
): Promise<{ errors: Record<string, string[]>; uploads: CheckedUpload[] }> {
  const errors: Record<string, string[]> = {}
  for (const [field, kind] of [
    ["cover_image_path", "cover"],
    ["waiver_path", "waiver"],
  ] as const) {
    const path = fields[field]
    if (!path || path === current[field]) continue
    const checked = await checkUploadedFile(supabase, organizationId, kind, path)
    if (!checked.ok) errors[field] = [checked.message]
  }

  const uploads: CheckedUpload[] = []
  for (const document of documents) {
    if (document.id || !document.path) continue
    const checked = await checkUploadedFile(supabase, organizationId, "document", document.path)
    if (checked.ok) uploads.push({ title: document.title, path: document.path, size: checked.size })
    else errors.documents = [`${document.title}: ${checked.message}`]
  }
  return { errors, uploads }
}

async function attempt(part: EventPart, unsaved: EventPart[], save: () => Promise<unknown>) {
  try {
    if ((await save()) === "stale") unsaved.push(part)
  } catch (error) {
    console.error(`[${CONTEXT}] the event saved but its ${part} didn't`, error)
    unsaved.push(part)
  }
}

function saved(event: Event, unsaved: EventPart[]): SavedEvent {
  return unsaved.length > 0 ? { ...event, unsavedParts: unsaved } : event
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Staff-only (admin and manager, matching the events RLS). Inputs are
 * validated against the same rules as the events table's check constraints
 * (end after start, capacity of at least 1, registration deadline no later
 * than the start), so a bad date comes back as a field error, not a database
 * error. New events start as drafts, and status can't be set here; lifecycle
 * transitions are FOR-80's. The audit log records creation and status changes
 * through database triggers, so nothing is written to it from here.
 *
 * Besides the event's own fields, a create takes:
 *   - `repeat` ({ frequency, untilDate | count }): makes a series, every date
 *     inserted at once (createSeriesEvents);
 *   - `questions`, `roles`, `documents`: saved once the event exists, on
 *     every date of a series. Documents are files already uploaded through
 *     prepareEventFileUpload, as { title, path }.
 * If one of those fails after the event saved, the event comes back with
 * `unsavedParts` naming it.
 */
export async function createEvent(input: unknown): Promise<EventMutationResult<SavedEvent>> {
  const parsed = eventSchema.safeParse(input)
  const extras = eventCreateExtrasSchema.safeParse(input)
  if (!parsed.success || !extras.success) {
    return { ok: false, error: { type: "validation", fieldErrors: mergeErrors(parsed, extras) } }
  }
  const { repeat, questions = [], roles = [], documents = [] } = extras.data
  const problem = repeat ? repeatProblem(parsed.data, repeat) : null
  if (problem) return { ok: false, error: { type: "validation", fieldErrors: { repeat: [problem] } } }

  const staff = await requireStaffMembership(CONTEXT)
  if (!staff.ok) return staff
  const { supabase, organizationId } = staff.data

  try {
    const files = await checkFiles(supabase, organizationId, parsed.data, {}, documents)
    if (Object.keys(files.errors).length > 0) {
      return { ok: false, error: { type: "validation", fieldErrors: files.errors } }
    }

    const events = repeat
      ? await createSeriesEvents(supabase, organizationId, parsed.data, repeat)
      : [await eventRepo.create({ ...parsed.data, organization_id: organizationId })]
    const ids = events.map((event) => event.id)

    const unsaved: EventPart[] = []
    if (questions.length > 0) {
      await attempt("questions", unsaved, () => insertEventQuestions(supabase, organizationId, ids, questions))
    }
    if (roles.length > 0) await attempt("roles", unsaved, () => insertEventRoles(supabase, ids, roles))
    if (files.uploads.length > 0) {
      await attempt("documents", unsaved, () => insertEventDocuments(supabase, organizationId, ids, files.uploads))
    }
    return { ok: true, data: saved(events[0], unsaved) }
  } catch (error) {
    return { ok: false, error: mapWriteError(error) }
  }
}

/**
 * Changes only the fields given; null clears an optional one. The date rules
 * are checked on the stored dates merged with the new ones, so moving just the
 * start still can't put it after the end. An event in another organization
 * reads as not found.
 *
 * `questions`, `roles` and `documents`, when given, replace the event's own
 * (see syncEventQuestions, syncEventRoles, syncEventDocuments). An event in a
 * series is edited on its own: the other dates keep their details. A
 * replaced cover or waiver file is removed once no other event uses it.
 */
export async function updateEvent(id: string, input: unknown): Promise<EventMutationResult<SavedEvent>> {
  const parsed = eventUpdateSchema.safeParse(input)
  const extras = eventUpdateExtrasSchema.safeParse(input)
  if (!parsed.success || !extras.success) {
    return { ok: false, error: { type: "validation", fieldErrors: mergeErrors(parsed, extras) } }
  }
  // Keys the caller left out stay untouched.
  const changes = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined)
  ) as typeof parsed.data
  const { questions, roles, documents } = extras.data

  const staff = await requireStaffMembership(CONTEXT)
  if (!staff.ok) return staff
  const { supabase, organizationId } = staff.data

  try {
    const current = await eventRepo.getById(id)
    if (!current) return { ok: false, error: { type: "not-found" } }

    const dateErrors = eventDateErrors({ ...current, ...changes })
    if (Object.keys(dateErrors).length > 0) {
      return { ok: false, error: { type: "validation", fieldErrors: dateErrors } }
    }
    // The table only checks capacity >= 1. A new limit under the sign-ups already in would
    // read "12/5" without removing anyone, so it is refused here.
    const capacityProblem = capacityBelowRegisteredError(changes.capacity, current)
    if (capacityProblem) {
      return { ok: false, error: { type: "validation", fieldErrors: { capacity: [capacityProblem] } } }
    }
    const files = await checkFiles(supabase, organizationId, changes, current, documents ?? [])
    if (Object.keys(files.errors).length > 0) {
      return { ok: false, error: { type: "validation", fieldErrors: files.errors } }
    }

    const event = Object.keys(changes).length === 0 ? current : await eventRepo.update(id, changes)

    const unsaved: EventPart[] = []
    if (questions) {
      await attempt("questions", unsaved, () => syncEventQuestions(supabase, organizationId, id, questions))
    }
    if (roles) await attempt("roles", unsaved, () => syncEventRoles(supabase, id, roles))
    if (documents) {
      await attempt("documents", unsaved, () => syncEventDocuments(supabase, organizationId, id, documents, files.uploads))
    }

    if (current.cover_image_path && current.cover_image_path !== event.cover_image_path) {
      await removeUnusedFiles(supabase, "cover", [current.cover_image_path])
    }
    if (current.waiver_path && current.waiver_path !== event.waiver_path) {
      await removeUnusedFiles(supabase, "waiver", [current.waiver_path])
    }
    return { ok: true, data: saved(event, unsaved) }
  } catch (error) {
    return { ok: false, error: (await capacityRefusal(id, changes.capacity, error)) ?? mapWriteError(error) }
  }
}
