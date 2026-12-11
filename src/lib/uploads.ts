import type { SupabaseClient } from "@supabase/supabase-js"

import { generatedFileName } from "@/lib/storage"

/**
 * Uploads that a server function hands out and then checks, so the browser
 * never picks a storage path: the server names the file and signs a one-time
 * upload to that name (`prepareSignedUpload`), the browser sends the bytes
 * straight to storage (no 5 MB body through a server action), and the server
 * then confirms the file is there and is what it should be (`storedFile`)
 * before any row points at it. The bucket's own size and type limits apply to
 * the upload as well.
 */

/** File types the app accepts, and the extension each is stored with. Each caller checks the type first. */
const UPLOAD_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  // Event documents only.
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
}

/** Where the browser sends the file: the server-chosen path and its one-time token. */
export type UploadSlot = { path: string; token: string }

/** The file as storage holds it. */
export type StoredFile = { size: number; contentType: string }

/**
 * A new path directly inside `folder`, named by us. The extension comes from
 * the checked type, not from whatever the file was called.
 */
export function uploadPath(folder: string, contentType: string): string {
  return `${folder}/${generatedFileName(`upload.${UPLOAD_EXTENSIONS[contentType] ?? "bin"}`)}`
}

const GENERATED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/

/** True for a path `uploadPath(folder, …)` could have made: one generated name, directly inside `folder`. */
export function isUploadPath(path: unknown, folder: string): path is string {
  if (typeof path !== "string" || !path.startsWith(`${folder}/`)) return false
  return GENERATED_NAME.test(path.slice(folder.length + 1))
}

/** Signs a one-time upload to a new path in `folder`. Storage applies the caller's insert policy. */
export async function prepareSignedUpload(
  supabase: SupabaseClient,
  bucket: string,
  folder: string,
  contentType: string
): Promise<UploadSlot | null> {
  const path = uploadPath(folder, contentType)
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path)
  if (error || !data) {
    console.error(`[uploads] couldn't sign an upload to ${bucket}`, error)
    return null
  }
  return { path, token: data.token }
}

/**
 * The file at `path`, as far as the caller can see it, or null when it isn't
 * there. Reads the folder listing (a select the caller's policy allows), so
 * the size and type are storage's, not what the browser claimed.
 */
export async function storedFile(supabase: SupabaseClient, bucket: string, path: string): Promise<StoredFile | null> {
  const slash = path.lastIndexOf("/")
  const folder = path.slice(0, slash)
  const name = path.slice(slash + 1)
  const { data, error } = await supabase.storage.from(bucket).list(folder, { search: name, limit: 10 })
  if (error) {
    console.error(`[uploads] couldn't read ${bucket}`, error)
    return null
  }
  const file = data?.find((entry) => entry.name === name)
  const metadata = (file?.metadata ?? {}) as { size?: unknown; mimetype?: unknown }
  if (!file || typeof metadata.size !== "number" || typeof metadata.mimetype !== "string") return null
  return { size: metadata.size, contentType: metadata.mimetype }
}
