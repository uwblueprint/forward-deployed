import { getSupabaseEnv } from "@/lib/supabase/env"

/** Buckets anyone can read by URL (see the storage migrations). Private buckets need a signed URL instead. */
export type PublicBucket = "event-covers" | "avatars" | "org-assets"

/**
 * The address of a file in a public bucket, for an <img src>. `path` is what
 * the database stores (e.g. `events.cover_image_path`); null in, null out, so
 * callers can pass a column straight through.
 */
export function publicFileUrl(bucket: PublicBucket, path: string | null | undefined): string | null {
  if (!path) return null
  const { url } = getSupabaseEnv()
  const encoded = path.split("/").map(encodeURIComponent).join("/")
  return `${url.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${encoded}`
}

/**
 * A storage file name that is ours, not the uploader's: nothing a person
 * typed goes into a path that access rules read folder by folder. Keeps the
 * extension so the file opens as what it is.
 */
export function generatedFileName(original: string): string {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(original)?.[1]?.toLowerCase()
  return extension ? `${crypto.randomUUID()}.${extension}` : crypto.randomUUID()
}
