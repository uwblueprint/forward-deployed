import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import type { Result } from "@/lib/result"
import { backendError, type BackendError } from "@/lib/server-errors"
import { staffSession } from "@/lib/staff-session"
import type { Database } from "@/lib/supabase/database.types"

export type EventFileLinkError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  /** No such event, document, sign-up or answer in the caller's organization, or no file stored. */
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type EventFileLinkResult<T> = Result<T, EventFileLinkError>

/** Long enough to follow the redirect, short enough that a copied link is soon useless. */
const FILE_LINK_SECONDS = 60

/**
 * A short-lived link to a stored file; `download` makes it a download, under
 * that name when it is one. Storage refuses a file the caller may not read
 * (its policies mirror the tables'), and a missing file has no link either:
 * both read as not found.
 */
export async function signedLink(
  supabase: SupabaseClient<Database>,
  bucket: "event-documents" | "waivers" | "registration-files",
  path: string,
  download?: true | string
): Promise<Result<string, { type: "not-found" }>> {
  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, FILE_LINK_SECONDS, download ? { download } : undefined)
  if (!data?.signedUrl) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: data.signedUrl }
}

/** One of an event's attached documents. RLS on event_documents decides who reads the row. */
export async function eventDocumentLink(
  supabase: SupabaseClient<Database>,
  eventId: string,
  documentId: string,
  context: string
): Promise<Result<string, { type: "not-found" } | BackendError>> {
  const { data, error } = await supabase
    .from("event_documents")
    .select("storage_path")
    .eq("id", documentId)
    .eq("event_id", eventId)
    .maybeSingle()
  if (error) return { ok: false, error: backendError(context, error) }
  if (!data) return { ok: false, error: { type: "not-found" } }
  return signedLink(supabase, "event-documents", data.storage_path)
}

/**
 * Plain server-side functions - not Server Actions. The manage page links to
 * Route Handlers that call these and redirect, so a link on the page never
 * goes stale: each visit gets a fresh short-lived link, and only after the
 * access check. Staff-only; RLS and the storage policies scope every read to
 * the caller's organization.
 */

/** A document staff attached to the event (private bucket event-documents). */
export async function getEventDocumentUrl(eventId: string, documentId: string): Promise<EventFileLinkResult<string>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  if (!z.guid().safeParse(eventId).success || !z.guid().safeParse(documentId).success) {
    return { ok: false, error: { type: "not-found" } }
  }
  return eventDocumentLink(supabase, eventId, documentId, "events/eventFiles")
}

/** The blank waiver for this event (private bucket waivers). */
export async function getEventWaiverUrl(eventId: string): Promise<EventFileLinkResult<string>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const { data, error } = await supabase.from("events").select("waiver_path").eq("id", eventId).maybeSingle()
  if (error) return { ok: false, error: backendError("events/eventFiles", error) }
  if (!data?.waiver_path) return { ok: false, error: { type: "not-found" } }
  return signedLink(supabase, "waivers", data.waiver_path)
}

/**
 * A file a volunteer uploaded as an answer to one of the event's sign-up
 * questions (private bucket registration-files), as a download. The question
 * must be a file question in the sign-up's own snapshot, and the answer is
 * read from the sign-up itself: nothing from the request names a path.
 */
export async function getRegistrationFileUrl(
  eventId: string,
  registrationId: string,
  questionId: string
): Promise<EventFileLinkResult<string>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  if (![eventId, registrationId, questionId].every((id) => z.guid().safeParse(id).success)) {
    return { ok: false, error: { type: "not-found" } }
  }

  const { data, error } = await supabase
    .from("registrations")
    .select("questions, custom_responses")
    .eq("id", registrationId)
    .eq("event_id", eventId)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("events/eventFiles", error) }
  if (!data) return { ok: false, error: { type: "not-found" } }

  const asked = Array.isArray(data.questions)
    ? data.questions.some(
        (question) =>
          typeof question === "object" &&
          question !== null &&
          !Array.isArray(question) &&
          question.id === questionId &&
          question.field_type === "file"
      )
    : false
  const responses = data.custom_responses
  const path =
    typeof responses === "object" && responses !== null && !Array.isArray(responses) ? responses[questionId] : null
  if (!asked || typeof path !== "string" || path.trim() === "") return { ok: false, error: { type: "not-found" } }
  return signedLink(supabase, "registration-files", path, true)
}
