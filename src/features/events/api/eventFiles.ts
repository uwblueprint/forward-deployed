import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { backendError } from "@/lib/server-errors"
import type { Database } from "@/lib/supabase/database.types"
import { generatedFileName } from "@/lib/storage"

import {
  EVENT_FILE_KINDS,
  EVENT_FILE_RULES,
  eventFileDescriptionSchema,
  eventFileProblem,
  type EventFileKind,
} from "../schemas/eventFiles"
import type { EventMutationResult } from "./manageEvents"
import { requireEventStaff } from "./staffContext"

const CONTEXT = "events/eventFiles"

/** Where a browser uploads one file: a path the server chose and a one-time token for it. */
export type EventFileUpload = {
  kind: EventFileKind
  bucket: string
  path: string
  token: string
}

// The stored name comes from the file's type, never from what the uploader named it.
const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
}

// What generatedFileName produces: a random UUID and the extension.
const GENERATED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.[a-z0-9]{1,8})?$/

/** True for a file this app named, directly inside the organization's folder. */
export function isOwnUploadPath(organizationId: string, path: string): boolean {
  const [folder, name, ...rest] = path.split("/")
  return folder === organizationId && rest.length === 0 && GENERATED_NAME.test(name ?? "")
}

function validation(field: string, message: string) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: { [field]: [message] } } }
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action; do not add "use server" to this file.
 *
 * Staff-only. Checks the file's type and size, picks its storage path
 * ({organization_id}/{generated name}) and returns a signed upload URL token
 * for that one path, so the bytes go straight from the browser to Storage
 * and the browser never chooses where. The bucket enforces the same type and
 * size limits on the upload itself, and saving the event checks the stored
 * file again (checkUploadedFile).
 */
export async function prepareEventFileUpload(kind: unknown, file: unknown): Promise<EventMutationResult<EventFileUpload>> {
  const parsedKind = z.enum(EVENT_FILE_KINDS).safeParse(kind)
  const parsedFile = eventFileDescriptionSchema.safeParse(file)
  if (!parsedKind.success || !parsedFile.success) return validation("file", "Choose a file to upload.")
  const problem = eventFileProblem(parsedKind.data, parsedFile.data)
  if (problem) return validation("file", problem)

  const staff = await requireEventStaff(CONTEXT)
  if (!staff.ok) return staff
  const { supabase, organizationId } = staff.data

  const { bucket } = EVENT_FILE_RULES[parsedKind.data]
  const path = `${organizationId}/${generatedFileName(`upload.${EXTENSIONS[parsedFile.data.type] ?? "bin"}`)}`
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: backendError(CONTEXT, error) }
  return { ok: true, data: { kind: parsedKind.data, bucket, path: data.path, token: data.token } }
}

/** The stored file's real size and type, or null when there is no such file. Throws on a backend error. */
async function storedFile(
  supabase: SupabaseClient<Database>,
  kind: EventFileKind,
  path: string
): Promise<{ size: number; type: string } | null> {
  const [folder, name] = path.split("/")
  const { data, error } = await supabase.storage
    .from(EVENT_FILE_RULES[kind].bucket)
    .list(folder, { search: name, limit: 10 })
  if (error) throw error
  const match = data?.find((file) => file.name === name)
  if (!match) return null
  const metadata = (match.metadata ?? {}) as { size?: unknown; mimetype?: unknown }
  return {
    size: typeof metadata.size === "number" ? metadata.size : 0,
    type: typeof metadata.mimetype === "string" ? metadata.mimetype : "",
  }
}

/**
 * Checks a path the browser sent back after uploading: one of this app's
 * own uploads in the organization's folder, there in Storage, and of an
 * allowed type and size as Storage recorded it. Returns the file's size, or
 * the problem to show. Throws on a backend error.
 */
export async function checkUploadedFile(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  kind: EventFileKind,
  path: string
): Promise<{ ok: true; size: number } | { ok: false; message: string }> {
  if (!isOwnUploadPath(organizationId, path)) return { ok: false, message: "Upload the file again." }
  const stored = await storedFile(supabase, kind, path)
  if (!stored) return { ok: false, message: "That upload didn't finish. Upload the file again." }
  const problem = eventFileProblem(kind, { name: path, type: stored.type, size: stored.size })
  return problem ? { ok: false, message: problem } : { ok: true, size: stored.size }
}

/**
 * Removes files no event uses any more, e.g. a replaced cover. Events in a
 * series share their cover and waiver, so a file another event still names
 * is kept. Best effort: a file left behind is only clutter, so failures are
 * logged, not returned.
 */
export async function removeUnusedFiles(supabase: SupabaseClient<Database>, kind: EventFileKind, paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (unique.length === 0) return
  try {
    const stillUsed = new Set<string>()
    if (kind === "document") {
      const { data, error } = await supabase.from("event_documents").select("storage_path").in("storage_path", unique)
      if (error) throw error
      for (const row of data ?? []) stillUsed.add(row.storage_path)
    } else {
      const column = kind === "cover" ? "cover_image_path" : "waiver_path"
      const { data, error } = await supabase.from("events").select(column).in(column, unique)
      if (error) throw error
      for (const row of (data ?? []) as Record<string, string | null>[]) {
        if (row[column]) stillUsed.add(row[column])
      }
    }
    const unused = unique.filter((path) => !stillUsed.has(path))
    if (unused.length === 0) return
    const { error } = await supabase.storage.from(EVENT_FILE_RULES[kind].bucket).remove(unused)
    if (error) throw error
  } catch (error) {
    console.error(`[${CONTEXT}] could not remove unused files`, error)
  }
}

/**
 * Staff-only. Removes an upload the form no longer wants (replaced or
 * removed before saving). Only this app's own uploads in the caller's
 * organization, and only while no event or document uses the file.
 */
export async function discardEventFile(kind: unknown, path: unknown): Promise<EventMutationResult<{ path: string }>> {
  const parsedKind = z.enum(EVENT_FILE_KINDS).safeParse(kind)
  if (!parsedKind.success || typeof path !== "string") return validation("file", "Choose a file to remove.")

  const staff = await requireEventStaff(CONTEXT)
  if (!staff.ok) return staff
  const { supabase, organizationId } = staff.data
  if (!isOwnUploadPath(organizationId, path)) return { ok: false, error: { type: "not-found" } }

  await removeUnusedFiles(supabase, parsedKind.data, [path])
  return { ok: true, data: { path } }
}
