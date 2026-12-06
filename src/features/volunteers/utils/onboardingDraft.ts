import type { QuestionValues } from "@/components/common/custom-fields"
import type { Json } from "@/lib/supabase/database.types"

/**
 * The server-backed application draft (src/features/volunteers/api/applicationDrafts.ts)
 * stores one `responses` JSON blob. The in-progress resume path is kept in
 * the same blob under this key, since it's otherwise just another piece of
 * not-yet-submitted application state - `toCustomFieldAnswers`/
 * `validateCustomFieldAnswers` only ever read keys that match a real
 * `custom_fields.id` (a uuid), so this fixed, non-uuid key is always ignored
 * by both, and never reaches `submitVolunteerApplication`'s payload.
 *
 * Deliberately not in VolunteerOnboardingWizard.tsx: that file is
 * `"use client"`, which makes every export from it a client reference - the
 * server page needs to call this directly on a plain loaded draft row.
 */
export const RESUME_DRAFT_KEY = "__resumePath"

export interface VolunteerOnboardingDraft {
  responses: QuestionValues
  resumePath: string | null
}

/** Unpacks a loaded application_drafts row into question answers and the in-progress resume path. */
export function splitOnboardingDraft(responses: Record<string, Json>): VolunteerOnboardingDraft {
  const { [RESUME_DRAFT_KEY]: resume, ...answers } = responses
  return {
    responses: answers as QuestionValues,
    resumePath: typeof resume === "string" ? resume : null,
  }
}
