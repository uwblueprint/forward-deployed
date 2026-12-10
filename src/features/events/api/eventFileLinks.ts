import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"

export type EventFileLinkError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  /** No such event, document, sign-up or answer in the caller's organization, or no file stored. */
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type EventFileLinkResult<T> = Result<T, EventFileLinkError>

/** Long enough to follow the redirect, short enough that a copied link is soon useless. */
const FILE_LINK_SECONDS = 60

async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }
  return { ok: true as const, supabase }
}

type Supabase = Extract<Awaited<ReturnType<typeof staffSession>>, { ok: true }>["supabase"]

// Storage refuses a file the caller may not read (its policies mirror the tables'), and a
// missing file has no link either: both read as not found.
async function signedLink(
  supabase: Supabase,
  bucket: "event-documents" | "waivers" | "registration-files",
  path: string,
  download?: boolean
): Promise<EventFileLinkResult<string>> {
  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, FILE_LINK_SECONDS, download ? { download: true } : undefined)
  if (!data?.signedUrl) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: data.signedUrl }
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

  const { data, error } = await supabase
    .from("event_documents")
    .select("storage_path")
    .eq("id", documentId)
    .eq("event_id", eventId)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("events/eventFiles", error) }
  if (!data) return { ok: false, error: { type: "not-found" } }
  return signedLink(supabase, "event-documents", data.storage_path)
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
