import type { QuestionValues } from "@/components/common/custom-fields"
import type { Json } from "@/lib/supabase/database.types"

import type { ResumeFile } from "../schemas/volunteerSchema"
import { WAIVER_DRAFT_KEY, WAIVER_NAME_DRAFT_KEY, WAIVER_SIZE_DRAFT_KEY, type SignedWaiverFile } from "./signedWaiver"

/**
 * The server-backed application draft stores one `responses` JSON blob, and
 * the in-progress resume path is kept in it under this key. Answers are only
 * ever read by `custom_fields.id` (a uuid), so this key never reaches the
 * submitted application.
 *
 * Not in VolunteerOnboardingWizard.tsx: that file is "use client", and the
 * server page calls splitOnboardingDraft on the loaded row.
 */
export const RESUME_DRAFT_KEY = "__resumePath"
/**
 * The file's own name and size, kept beside the path for the same reason: the
 * stored file is renamed (see ResumeUpload), so without these the applicant
 * would see a generated name after a reload.
 */
export const RESUME_NAME_DRAFT_KEY = "__resumeName"
export const RESUME_SIZE_DRAFT_KEY = "__resumeSize"

export interface VolunteerOnboardingDraft {
  responses: QuestionValues
  resumePath: string | null
  resumeFile?: ResumeFile | null
  /** The signed copy of the organization's waiver, when one was attached. */
  waiver?: SignedWaiverFile | null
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
