import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { getUserRole } from "@/features/auth"
import { fullName } from "@/lib/format"
import type { Database } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { CHECK_VIOLATION, RLS_VIOLATION } from "@/lib/pg-errors"

export type ApplicationNoteEntryError =
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "unauthenticated" }
  | { type: "not-allowed" }
  | { type: "not-found" }
  | { type: "backend"; message: string }

export type ApplicationNoteEntryResult<T> = Result<T, ApplicationNoteEntryError>

/** One entry in an application's internal notes thread (Figma "Internal notes"). */
export interface ApplicationNoteEntry {
  id: string
  body: string
  createdAt: string
  /** The author's name; null when their account is gone or hidden. */
  authorName: string | null
  /** Written by the caller, who can delete it. */
  isOwn: boolean
  /**
   * The single note applications had before the thread (application_notes),
   * shown as an entry so it isn't lost. It is still the one a decision's
   * "Internal note" replaces, so it can't be deleted from the thread.
   */
  legacy: boolean
}

const NOTE_MAX = 5000

const addSchema = z.object({
  applicationId: z.guid(),
  body: z.string().trim().min(1, "Write a note first").max(NOTE_MAX, `Keep the note to ${NOTE_MAX} characters or fewer`),
})

const ENTRY_COLUMNS = "id, body, created_at, author_id, author:users!application_note_entries_author_id_fkey(first_name, last_name)"

type EntryRow = {
  id: string
  body: string
  created_at: string
  author_id: string | null
  author: { first_name: string | null; last_name: string | null } | null
}

function toEntry(row: EntryRow, userId: string): ApplicationNoteEntry {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
    authorName: fullName(row.author) || null,
    isOwn: row.author_id !== null && row.author_id === userId,
    legacy: false,
  }
}

/**
 * The thread for one application, newest first, with the old single note
 * placed by when it was last written. For a caller already known to be an
 * admin who may see the application's notes (RLS hides them from everyone
 * else, so anyone else just gets an empty thread). Used by the application and
 * profile reads, which have a client and a user in hand.
 */
export async function readNoteThread(
  supabase: SupabaseClient<Database>,
  applicationId: string,
  userId: string
): Promise<Result<ApplicationNoteEntry[], { type: "backend"; message: string }>> {
  const [entries, legacy] = await Promise.all([
    supabase
      .from("application_note_entries")
      .select(ENTRY_COLUMNS)
      .eq("application_id", applicationId)
      .order("created_at", { ascending: false }),
    supabase
      .from("application_notes")
      .select("internal_note, updated_at, updated_by, author:users!application_notes_updated_by_fkey(first_name, last_name)")
      .eq("application_id", applicationId)
      .maybeSingle(),
  ])

  const failed = entries.error ?? legacy.error
  if (failed) return { ok: false, error: backendError("crm/applicationNoteEntries", failed) }

  const thread = (entries.data ?? []).map((row) => toEntry(row, userId))
  if (legacy.data) {
    thread.push({
      id: `legacy-${applicationId}`,
      body: legacy.data.internal_note,
      createdAt: legacy.data.updated_at,
      authorName: fullName(legacy.data.author) || null,
      isOwn: false,
      legacy: true,
    })
  }
  // Compared as times: the same instant can be written with different offsets or precision.
  thread.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return { ok: true, data: thread }
}

async function adminSession() {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false as const, error: { type: "unauthenticated" as const } }
  // RLS hides notes from everyone else, which would read as an empty thread or
  // "nothing deleted"; say so instead.
  if ((await getUserRole(user)) !== "admin") return { ok: false as const, error: { type: "not-allowed" as const } }
  return { ok: true as const, supabase, userId: user.id }
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * Internal notes are for admins of the application's organization, never on
 * their own application (RLS on application_note_entries). Entries can't be
 * edited; their author can delete them.
 */

/** The thread, for an admin. Another organization's application, or the caller's own, reads as empty. */
export async function listApplicationNotes(applicationId: string): Promise<ApplicationNoteEntryResult<ApplicationNoteEntry[]>> {
  if (!z.guid().safeParse(applicationId).success) return { ok: false, error: { type: "not-found" } }
  const session = await adminSession()
  if (!session.ok) return session
  return readNoteThread(session.supabase, applicationId, session.userId)
}

/** Adds a note to the thread, signed by the caller (the database records who and when). */
export async function addApplicationNote(
  applicationId: string,
  body: string
): Promise<ApplicationNoteEntryResult<ApplicationNoteEntry>> {
  const parsed = addSchema.safeParse({ applicationId, body })
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(parsed.error).fieldErrors } }
  }

  const session = await adminSession()
  if (!session.ok) return session

  const { data, error } = await session.supabase
    .from("application_note_entries")
    .insert({ application_id: parsed.data.applicationId, body: parsed.data.body })
    .select(ENTRY_COLUMNS)
    .single()

  if (error?.code === RLS_VIOLATION) return { ok: false, error: { type: "not-allowed" } }
  if (error?.code === CHECK_VIOLATION) {
    return { ok: false, error: { type: "validation", fieldErrors: { body: ["Write a note first"] } } }
  }
  if (error) return { ok: false, error: backendError("crm/applicationNoteEntries", error) }

  return { ok: true, data: toEntry(data, session.userId) }
}

/** Deletes one of the caller's own notes. Anyone else's, or one that's gone, is not found. */
export async function deleteApplicationNote(entryId: string): Promise<ApplicationNoteEntryResult<{ id: string }>> {
  if (!z.guid().safeParse(entryId).success) return { ok: false, error: { type: "not-found" } }

  const session = await adminSession()
  if (!session.ok) return session

  const { data, error } = await session.supabase
    .from("application_note_entries")
    .delete()
    .eq("id", entryId)
    .eq("author_id", session.userId)
    .select("id")
    .maybeSingle()

  if (error) return { ok: false, error: backendError("crm/applicationNoteEntries", error) }
  if (!data) return { ok: false, error: { type: "not-found" } }
  return { ok: true, data }
}
