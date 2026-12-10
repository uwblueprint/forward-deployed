import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/supabase/database.types"
import { generatedFileName } from "@/lib/storage"

import type { EventDocumentDraft } from "../schemas/eventSchema"
import { removeUnusedFiles } from "./eventFiles"

const BUCKET = "event-documents"

/** A new upload ready to attach: its checked path and its size as Storage recorded it. */
export type CheckedUpload = { title: string; path: string; size: number }

/**
 * Attaches new uploads to new events. The first event takes each file as
 * uploaded; every other date of a series gets its own copy (a stored file
 * belongs to one document). Throws on a database or storage error.
 */
export async function insertEventDocuments(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  eventIds: string[],
  uploads: CheckedUpload[]
) {
  if (uploads.length === 0 || eventIds.length === 0) return
  const rows: Database["public"]["Tables"]["event_documents"]["Insert"][] = []
  for (const [index, eventId] of eventIds.entries()) {
    for (const upload of uploads) {
      let path = upload.path
      if (index > 0) {
        path = `${organizationId}/${generatedFileName(upload.path)}`
        const { error } = await supabase.storage.from(BUCKET).copy(upload.path, path)
        if (error) throw error
      }
      rows.push({ event_id: eventId, organization_id: organizationId, title: upload.title, storage_path: path, file_size: upload.size })
    }
  }
  const { error } = await supabase.from("event_documents").insert(rows)
  if (error) throw error
}

/**
 * Makes the event's documents exactly `documents`: removes the ones left out
 * (and their files), renames the rest, attaches the new uploads. Throws on a
 * database error; files that can't be removed are left behind and logged.
 */
export async function syncEventDocuments(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  eventId: string,
  documents: EventDocumentDraft[],
  uploads: CheckedUpload[]
) {
  const { data: current, error: readError } = await supabase
    .from("event_documents")
    .select("id, title, storage_path")
    .eq("event_id", eventId)
  if (readError) throw readError

  const wanted = new Map(documents.flatMap((document) => (document.id ? [[document.id, document.title] as const] : [])))
  const removed = (current ?? []).filter((row) => !wanted.has(row.id))
  if (removed.length > 0) {
    const { error } = await supabase
      .from("event_documents")
      .delete()
      .eq("event_id", eventId)
      .in(
        "id",
        removed.map((row) => row.id)
      )
    if (error) throw error
    await removeUnusedFiles(
      supabase,
      "document",
      removed.map((row) => row.storage_path)
    )
  }

  for (const row of current ?? []) {
    const title = wanted.get(row.id)
    if (title === undefined || title === row.title) continue
    const { error } = await supabase.from("event_documents").update({ title }).eq("id", row.id).eq("event_id", eventId)
    if (error) throw error
  }

  await insertEventDocuments(supabase, organizationId, [eventId], uploads)
}
