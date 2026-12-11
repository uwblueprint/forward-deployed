import { getUserRole } from "@/features/auth"
import { RLS_VIOLATION } from "@/lib/pg-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"
import { backendError } from "@/lib/server-errors"
import { getSession } from "@/lib/supabase/session"

import { deleteAccountConfirmationSchema } from "../schemas/volunteerSettingsSchema"

export type DeleteAccountError =
  | { type: "unauthenticated" }
  /** Admins and managers keep their accounts: the database refuses them too. */
  | { type: "forbidden" }
  /** The typed confirmation didn't match. */
  | { type: "validation"; fieldErrors: Record<string, string[]> }
  | { type: "backend"; message: string }

export type DeleteAccountResult = Result<null, DeleteAccountError>

/**
 * Plain server-side function - not a Server Action. Call it from inside a
 * Server Action; do not add "use server" here.
 *
 * Deletes the caller's own account through delete_my_account() (which removes
 * their volunteer profiles, sign-ups, applications and login, and refuses
 * admins and managers), then removes the files it returns from Storage, then
 * signs out. The files are removed with the secret-key client because the
 * account that owned them is gone by then, and a file a row named was never
 * the volunteer's to remove. A file that can't be removed is logged, not
 * reported: the account is already deleted.
 */
export async function deleteMyAccount(confirmation: unknown): Promise<DeleteAccountResult> {
  const parsed = deleteAccountConfirmationSchema.safeParse(confirmation)
  if (!parsed.success) {
    return { ok: false, error: { type: "validation", fieldErrors: { confirmation: ["Type DELETE to confirm"] } } }
  }

  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }
  if (isStaffRole(await getUserRole(user))) return { ok: false, error: { type: "forbidden" } }

  const { data, error } = await supabase.rpc("delete_my_account")
  if (error) {
    if (error.code === RLS_VIOLATION) return { ok: false, error: { type: "forbidden" } }
    return { ok: false, error: backendError("volunteers/deleteAccount", error) }
  }

  await removeFiles(data ?? [])

  // The login is gone, so this mostly clears the session cookies here.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "local" })
  if (signOutError) console.error("[volunteers/deleteAccount] sign out after deleting failed", signOutError)

  return { ok: true, data: null }
}

async function removeFiles(files: { bucket_id: string; name: string }[]) {
  if (files.length === 0) return

  const byBucket = new Map<string, string[]>()
  for (const file of files) byBucket.set(file.bucket_id, [...(byBucket.get(file.bucket_id) ?? []), file.name])

  try {
    // Loaded only here, on the server, when an account is actually deleted.
    const { createSecretSupabaseClient } = await import("@/lib/supabase/admin")
    const storage = createSecretSupabaseClient().storage
    const results = await Promise.allSettled(
      [...byBucket].map(async ([bucket, names]) => {
        const { error } = await storage.from(bucket).remove(names)
        if (error) throw error
      })
    )
    for (const result of results) {
      if (result.status === "rejected") {
        console.error("[volunteers/deleteAccount] couldn't remove a deleted account's files", result.reason)
      }
    }
  } catch (error) {
    console.error("[volunteers/deleteAccount] couldn't remove a deleted account's files", error)
  }
}
