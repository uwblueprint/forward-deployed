import { z } from "zod"

import type { Result } from "@/lib/result"
import { BACKEND_ERROR_MESSAGE, backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"
import { prepareSignedUpload } from "@/lib/uploads"

import { REGISTRATION_FILE_MAX_BYTES, REGISTRATION_FILE_TYPES, type RegistrationFileType } from "../utils/registrationQuestions"

export type VolunteerEventFileError =
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  /** No such event or document for the caller, or no file to give. */
  | { type: "not-found" }
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "backend"; message: string }

export type VolunteerEventFileResult<T> = Result<T, VolunteerEventFileError>

/** What a volunteer uploads while signing up: an answer to a file question, or their signed waiver. */
export type RegistrationUploadKind = "answer" | "waiver"

const UPLOAD_BUCKETS = { answer: "registration-files", waiver: "signed-waivers" } as const

/** A signed upload: the bucket, the path chosen here, and the one-time token that lets the browser put the file there. */
export interface RegistrationUpload {
  bucket: (typeof UPLOAD_BUCKETS)[RegistrationUploadKind]
  path: string
  token: string
}

// Long enough to follow the redirect, short enough that a copied link is soon useless.
const LINK_SECONDS = 60

const FILE_TYPES = Object.keys(REGISTRATION_FILE_TYPES) as [RegistrationFileType, ...RegistrationFileType[]]

const uploadSchema = z.object({
  kind: z.enum(["answer", "waiver"]),
  type: z.enum(FILE_TYPES, { message: "Attach a PDF or an image (JPG, PNG or WebP)." }),
  size: z.number().int().positive().max(REGISTRATION_FILE_MAX_BYTES, { message: "Attach a file of 5 MB or less." }),
})

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * The first half of uploading a file while signing up. The browser says what
 * it is about to send; this checks the type and size, and signs a one-time
 * upload to a path it picks itself (a generated name in the caller's own
 * folder; see src/lib/uploads.ts). The bucket holds the bytes to the same
 * limits, and registerForEvent checks the stored file again before any row
 * names it.
 */
export async function prepareRegistrationUpload(input: unknown): Promise<VolunteerEventFileResult<RegistrationUpload>> {
  const parsed = uploadSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: volunteer, error } = await supabase.from("volunteers").select("id").eq("user_id", user.id).maybeSingle()
  if (error) return { ok: false, error: backendError("events/volunteerEventFiles", error) }
  if (!volunteer) return { ok: false, error: { type: "no-profile" } }

  const bucket = UPLOAD_BUCKETS[parsed.data.kind]
  const slot = await prepareSignedUpload(supabase, bucket, volunteer.id, parsed.data.type)
  if (!slot) return { ok: false, error: { type: "backend", message: BACKEND_ERROR_MESSAGE } }
  return { ok: true, data: { bucket, ...slot } }
}

/**
 * A short-lived link that downloads the blank waiver a volunteer signs for
 * this event: the event's own, or else the organization's. The page links to
 * a Route Handler that calls this and redirects, so the link never goes
 * stale. Any member of the organization may read it (the bucket's policy);
 * RLS hides events the caller can't see.
 */
export async function getVolunteerWaiverUrl(eventId: string): Promise<VolunteerEventFileResult<string>> {
  if (!z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: event, error } = await supabase
    .from("events")
    .select("organization_id, waiver_path")
    .eq("id", eventId)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("events/volunteerEventFiles", error) }
  if (!event) return { ok: false, error: { type: "not-found" } }

  let path = event.waiver_path
  if (!path) {
    const { data: organization, error: organizationError } = await supabase
      .from("organizations")
      .select("waiver_path")
      .eq("id", event.organization_id)
      .maybeSingle()
    if (organizationError) return { ok: false, error: backendError("events/volunteerEventFiles", organizationError) }
    path = organization?.waiver_path ?? null
  }
  if (!path) return { ok: false, error: { type: "not-found" } }

  const { data: link } = await supabase.storage.from("waivers").createSignedUrl(path, LINK_SECONDS, { download: "Waiver.pdf" })
  if (!link?.signedUrl) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: link.signedUrl }
}

/**
 * A short-lived link that opens one of an event's attached documents, for
 * a volunteer (like the staff page, it opens in the browser rather than downloading). The event_documents policy decides who reads the row: approved
 * volunteers who can see the event (and staff). Nothing from the request
 * names a path.
 */
export async function getVolunteerEventDocumentUrl(
  eventId: string,
  documentId: string
): Promise<VolunteerEventFileResult<string>> {
  if (!z.guid().safeParse(eventId).success || !z.guid().safeParse(documentId).success) {
    return { ok: false, error: { type: "not-found" } }
  }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: document, error } = await supabase
    .from("event_documents")
    .select("storage_path")
    .eq("id", documentId)
    .eq("event_id", eventId)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("events/volunteerEventFiles", error) }
  if (!document) return { ok: false, error: { type: "not-found" } }

  const { data: link } = await supabase.storage.from("event-documents").createSignedUrl(document.storage_path, LINK_SECONDS)
  if (!link?.signedUrl) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: link.signedUrl }
}
