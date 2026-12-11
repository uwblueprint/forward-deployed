import type { Json } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { isPlainObject } from "@/lib/isPlainObject"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"

import { myVolunteerId } from "./common"

export type ApplicationDraftError =
  | { type: "validation"; message: string }
  | { type: "unauthenticated" }
  | { type: "no-profile" }
  | { type: "backend"; message: string }

export type ApplicationDraftResult<T> = Result<T, ApplicationDraftError>

export interface ApplicationDraft {
  responses: Record<string, Json>
  updatedAt: string
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or Route Handler; do not add "use server" to this file.
 *
 * In-progress application answers, separate from `public.applications`,
 * which a volunteer can never edit once submitted. `application_drafts` has
 * one owner-only row per volunteer (volunteer_id is its primary key),
 * replaced wholesale on every save.
 *
 * loadDraft/deleteDraft don't filter by volunteer: RLS already limits every
 * row to `volunteer_id = current_volunteer_id()`, so there is at most one.
 * saveDraft looks the id up because an upsert needs the value to write.
 *
 * Deliberately permissive about shape: a draft can be incomplete, so the only
 * check is that it's a plain JSON object, as the `responses` jsonb column needs.
 */
export async function saveDraft(
  responses: unknown
): Promise<ApplicationDraftResult<null>> {
  if (!isPlainObject(responses)) {
    return { ok: false, error: { type: "validation", message: "Draft responses must be a JSON object" } }
  }

  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const volunteer = await myVolunteerId(supabase, user.id, "volunteers/applicationDrafts")
  if (!volunteer.ok) return volunteer

  // PostgREST's generated upsert always puts every submitted column,
  // including the conflict target (volunteer_id), in the UPDATE's SET list
  // - hence the UPDATE grant on volunteer_id in the migration, even though
  // its value never actually changes (RLS's with check still blocks
  // setting it to anyone else's).
  const { error } = await supabase
    .from("application_drafts")
    // responses is only known to be a plain object here, not recursively
    // JSON-safe (isPlainObject doesn't check that deeply) - same trust
    // boundary as any other "store whatever JSON-looking value was sent"
    // jsonb write.
    .upsert({ volunteer_id: volunteer.data, responses: responses as Record<string, Json> }, { onConflict: "volunteer_id" })

  if (error) {
    return { ok: false, error: backendError("volunteers/applicationDrafts", error) }
  }

  return { ok: true, data: null }
}

/** The caller's own draft, or `null` if they haven't saved one. */
export async function loadDraft(): Promise<ApplicationDraftResult<ApplicationDraft | null>> {
  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  const { data, error } = await supabase.from("application_drafts").select("responses, updated_at").maybeSingle()

  if (error) {
    return { ok: false, error: backendError("volunteers/applicationDrafts", error) }
  }
  if (!data) {
    return { ok: true, data: null }
  }

  return {
    ok: true,
    data: { responses: data.responses as Record<string, Json>, updatedAt: data.updated_at },
  }
}

/** Deletes the caller's own draft. Succeeds whether or not one existed. */
export async function deleteDraft(): Promise<ApplicationDraftResult<null>> {
  const { supabase, user } = await getSession()

  if (!user) {
    return { ok: false, error: { type: "unauthenticated" } }
  }

  // No filter needed: RLS limits this DELETE to the caller's one row.
  const { error } = await supabase.from("application_drafts").delete()

  if (error) {
    return { ok: false, error: backendError("volunteers/applicationDrafts", error) }
  }

  return { ok: true, data: null }
}
