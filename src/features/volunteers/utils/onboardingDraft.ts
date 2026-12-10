import type { QuestionValues } from "@/components/common/custom-fields"
import type { Json } from "@/lib/supabase/database.types"

import { WAIVER_DRAFT_KEY, WAIVER_NAME_DRAFT_KEY, WAIVER_SIZE_DRAFT_KEY, type SignedWaiverFile } from "./signedWaiver"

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
/**
 * The file's own name and size, kept beside the path for the same reason: the
 * stored file is renamed (see ResumeUpload), so without these the applicant
 * would see a generated name after a reload.
 */
export const RESUME_NAME_DRAFT_KEY = "__resumeName"
export const RESUME_SIZE_DRAFT_KEY = "__resumeSize"

/** What the applicant picked, as they knew it: the original file name and its size in bytes. */
export interface ResumeFileInfo {
  name: string
  size: number
}

export interface VolunteerOnboardingDraft {
  responses: QuestionValues
  resumePath: string | null
  resumeFile?: ResumeFileInfo | null
  /** The signed copy of the organization's waiver, when one was attached. */
  waiver?: SignedWaiverFile | null
}

/** "2.4 MB"; files under 0.1 MB read in KB so a small resume does not show as "0.0 MB". */
export function formatFileSize(bytes: number): string {
  const megabytes = bytes / (1024 * 1024)
  if (megabytes >= 0.1) return `${megabytes.toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Unpacks a loaded application_drafts row into question answers and the in-progress resume path. */
export function splitOnboardingDraft(responses: Record<string, Json>): VolunteerOnboardingDraft {
  const {
    [RESUME_DRAFT_KEY]: resume,
    [RESUME_NAME_DRAFT_KEY]: name,
    [RESUME_SIZE_DRAFT_KEY]: size,
    [WAIVER_DRAFT_KEY]: waiverPath,
    [WAIVER_NAME_DRAFT_KEY]: waiverName,
    [WAIVER_SIZE_DRAFT_KEY]: waiverSize,
    ...answers
  } = responses
  const resumePath = typeof resume === "string" && resume ? resume : null
  return {
    responses: answers as QuestionValues,
    resumePath,
    resumeFile:
      resumePath && typeof name === "string" && name && typeof size === "number" ? { name, size } : null,
    waiver:
      typeof waiverPath === "string" && waiverPath && typeof waiverName === "string" && waiverName && typeof waiverSize === "number"
        ? { path: waiverPath, name: waiverName, size: waiverSize }
        : null,
  }
}
