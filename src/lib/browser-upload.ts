// The browser's half of src/lib/uploads.ts. Call from event handlers only.
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

import type { UploadSlot } from "./uploads"

/**
 * Sends `file` to the one-time upload the server signed for it. False when
 * storage refuses it; throws when storage can't be reached.
 */
export async function uploadToSlot(bucket: string, { path, token }: UploadSlot, file: File): Promise<boolean> {
  const { error } = await createBrowserSupabaseClient()
    .storage.from(bucket)
    .uploadToSignedUrl(path, token, file, { contentType: file.type })
  return !error
}

/** Deletes an upload nothing will point at. Best effort: it never fails. */
export async function discardUpload(bucket: string, path: string): Promise<void> {
  await createBrowserSupabaseClient()
    .storage.from(bucket)
    .remove([path])
    .catch(() => {})
}
