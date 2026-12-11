import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { getUserRole } from "@/features/auth"
import type { Database } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"

/** A resume as the applicant picked it: its own name and size (the stored file is renamed). */
export interface ResumeFile {
  name: string
  size: number | null
}

/** A waiver a volunteer signed and uploaded (Figma "Volunteer CRM" > Documents > Waiver). */
export interface SignedWaiverDocument {
  id: string
  /** The name the file had when uploaded; null if it wasn't kept. */
  fileName: string | null
  fileSize: number | null
  uploadedAt: string
  /** The event it was signed for; null for the organization's own waiver. */
  eventTitle: string | null
  /** A photo of the signed paper rather than a PDF. */
  isImage: boolean
}

export type ApplicantDocumentsError =
  | { type: "unauthenticated" }
  | { type: "forbidden" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

/** The caller's session, for admins and managers only. */
export async function staffSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false as const, error: { type: "forbidden" as const } }

  return { ok: true as const, supabase, role, userId: user.id }
}

/** The resume columns of an application, as a ResumeFile, or null when only the stored file is known. */
export function resumeFileOf(row: { resume_file_name: string | null; resume_file_size: number | null }): ResumeFile | null {
  return row.resume_file_name ? { name: row.resume_file_name, size: row.resume_file_size } : null
}

/**
 * Every waiver the volunteer has signed, newest first: the organization's
 * and any event's. Signing again adds a row, so the newest one of each is the
 * current one. Staff of the volunteer's organization only (RLS); anyone else
 * gets an empty list.
 */
export async function readSignedWaivers(
  supabase: SupabaseClient<Database>,
  volunteerId: string
): Promise<Result<SignedWaiverDocument[], { type: "backend"; message: string }>> {
  const { data, error } = await supabase
    .from("signed_waivers")
    .select("id, file_name, file_size, uploaded_at, storage_path, event:events(title)")
    .eq("volunteer_id", volunteerId)
    .order("uploaded_at", { ascending: false })

  if (error) return { ok: false, error: backendError("crm/applicantDocuments", error) }

  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      id: row.id,
      fileName: row.file_name,
      fileSize: row.file_size,
      uploadedAt: row.uploaded_at,
      eventTitle: row.event?.title ?? null,
      isImage: !/\.pdf$/i.test(row.storage_path),
    })),
  }
}

/** Long enough to follow the redirect, short enough that a copied link is soon useless. */
const WAIVER_LINK_SECONDS = 60

/**
 * Plain server-side function - not a Server Action. Call it from a Route
 * Handler; do not add "use server" to this file.
 *
 * A short-lived link to one of a volunteer's signed waivers, for staff of
 * their organization. RLS decides both reads: another organization's waiver, or one
 * whose file is missing, is simply not found.
 */
export async function getSignedWaiverUrl(
  volunteerId: string,
  waiverId: string
): Promise<Result<string, ApplicantDocumentsError>> {
  const session = await staffSession()
  if (!session.ok) return session
  const { supabase } = session

  if (!z.guid().safeParse(volunteerId).success || !z.guid().safeParse(waiverId).success) {
    return { ok: false, error: { type: "not-found" } }
  }

  const { data: waiver, error } = await supabase
    .from("signed_waivers")
    .select("storage_path")
    .eq("id", waiverId)
    .eq("volunteer_id", volunteerId)
    .maybeSingle()
  if (error) return { ok: false, error: backendError("crm/applicantDocuments", error) }
  if (!waiver) return { ok: false, error: { type: "not-found" } }

  const { data: link } = await supabase.storage.from("signed-waivers").createSignedUrl(waiver.storage_path, WAIVER_LINK_SECONDS)
  if (!link?.signedUrl) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data: link.signedUrl }
}
