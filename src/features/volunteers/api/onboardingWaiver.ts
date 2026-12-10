import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { UNIQUE_VIOLATION } from "@/lib/pg-errors"
import { isUploadPath, prepareSignedUpload, storedFile, type UploadSlot } from "@/lib/uploads"

import { signedWaiverProblem, signedWaiverSubmissionSchema, signedWaiverUploadSchema } from "../utils/signedWaiver"

export type SignedWaiverUploadError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "backend"; message: string }

const BUCKET = "signed-waivers"

function waiverError(message: string) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: { waiver: [message] } } }
}

/**
 * Plain server-side function - not a Server Action.
 *
 * A one-time upload slot for the applicant's signed copy of the
 * organization's waiver, in their own folder of the signed-waivers bucket,
 * for a file of this type and size. The server names the file (see
 * src/lib/uploads.ts); the browser only sends the bytes.
 */
export async function prepareSignedWaiverUpload(input: unknown): Promise<Result<UploadSlot, SignedWaiverUploadError>> {
  const parsed = signedWaiverUploadSchema.safeParse(input)
  if (!parsed.success) return waiverError("Attach the signed waiver")
  const problem = signedWaiverProblem(parsed.data.contentType, parsed.data.size)
  if (problem) return waiverError(problem)

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const { data: volunteer, error } = await supabase.from("volunteers").select("id").eq("user_id", user.id).maybeSingle()
  if (error) return { ok: false, error: backendError("volunteers/onboardingWaiver", error) }
  if (!volunteer) return { ok: false, error: { type: "no-profile" } }

  const slot = await prepareSignedUpload(supabase, BUCKET, volunteer.id, parsed.data.contentType)
  if (!slot) return { ok: false, error: backendError("volunteers/onboardingWaiver", "no upload slot") }
  return { ok: true, data: slot }
}

/**
 * Records the applicant's signed copy of the organization's waiver (no
 * event), for submitVolunteerApplication. The path must be one the server
 * named in the volunteer's own folder, and the file must be there, of an
 * allowed type and size; its size is storage's, not the browser's. Sending the
 * same file again (a retried submit) finds it already recorded.
 */
export async function recordOrganizationWaiver(
  supabase: SupabaseClient<Database>,
  volunteerId: string,
  waiver: unknown
): Promise<Result<null, SignedWaiverUploadError>> {
  const parsed = signedWaiverSubmissionSchema.safeParse(waiver)
  if (!parsed.success || !isUploadPath(parsed.data.path, volunteerId)) return waiverError("Attach the signed waiver again")
  const { path, name } = parsed.data

  const file = await storedFile(supabase, BUCKET, path)
  if (!file) return waiverError("The waiver upload didn't finish. Attach it again.")
  const problem = signedWaiverProblem(file.contentType, file.size)
  if (problem) return waiverError(problem)

  const { error } = await supabase
    .from("signed_waivers")
    .insert({ volunteer_id: volunteerId, event_id: null, storage_path: path, file_name: name, file_size: file.size })
  if (error && error.code !== UNIQUE_VIOLATION) return { ok: false, error: backendError("volunteers/onboardingWaiver", error) }
  return { ok: true, data: null }
}
