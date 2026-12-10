// Browser side of an event file upload: check the file, ask the server where
// it goes, send the bytes straight to Storage. Call from event handlers only.
import { createBrowserSupabaseClient } from "@/lib/supabase/client"

import { discardEventFileAction, prepareEventFileUploadAction } from "../api/actions"
import { eventFileProblem, type EventFileKind } from "../schemas/eventFiles"
import { eventSaveErrorMessage } from "./eventErrorMessages"

export type EventFileUploadResult = { ok: true; path: string } | { ok: false; message: string }

/** Uploads one file for the event form and returns where it was stored. */
export async function uploadEventFile(kind: EventFileKind, file: File): Promise<EventFileUploadResult> {
  const description = { name: file.name, type: file.type, size: file.size }
  // The server checks again; checking here shows the reason before anything is sent.
  const problem = eventFileProblem(kind, description)
  if (problem) return { ok: false, message: problem }

  try {
    const prepared = await prepareEventFileUploadAction(kind, description)
    if (!prepared.ok) {
      const message =
        prepared.error.type === "validation" ? prepared.error.fieldErrors.file?.[0] : eventSaveErrorMessage(prepared.error)
      return { ok: false, message: message ?? "Couldn't upload the file. Try again." }
    }
    const { bucket, path, token } = prepared.data
    const { error } = await createBrowserSupabaseClient()
      .storage.from(bucket)
      .uploadToSignedUrl(path, token, file, { contentType: file.type })
    if (error) return { ok: false, message: "Couldn't upload the file. Try again." }
    return { ok: true, path }
  } catch {
    return { ok: false, message: "Couldn't upload the file. Check your connection and try again." }
  }
}

/** Best effort: an upload the form dropped before saving is only clutter, so failures are ignored. */
export function discardUpload(kind: EventFileKind, path: string) {
  void discardEventFileAction(kind, path).catch(() => {})
}
