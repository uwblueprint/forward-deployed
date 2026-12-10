import { z } from "zod"

/**
 * The organization's waiver, signed: what onboarding accepts, checked in the
 * browser before uploading and again on the server. Same limits as the
 * signed-waivers bucket (supabase/migrations/20261210020000_waivers.sql): a
 * PDF or a photo of the signed paper, 5 MB or less.
 */
export const SIGNED_WAIVER_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const
export const SIGNED_WAIVER_MAX_BYTES = 5 * 1024 * 1024

/** Kept in the application draft beside the resume, so a reload keeps the attached waiver. */
export const WAIVER_DRAFT_KEY = "__waiverPath"
export const WAIVER_NAME_DRAFT_KEY = "__waiverName"
export const WAIVER_SIZE_DRAFT_KEY = "__waiverSize"

/** The signed copy as the wizard holds it: the server-named path, and the file's own name and size for display. */
export interface SignedWaiverFile {
  path: string
  name: string
  size: number
}

/** Why a picked file can't be the signed waiver, or null when it can. */
export function signedWaiverProblem(contentType: string, size: number): string | null {
  if (!(SIGNED_WAIVER_TYPES as readonly string[]).includes(contentType)) return "Attach a PDF or a photo (JPG, PNG or WebP)"
  if (size === 0) return "Attach a file that isn’t empty"
  if (size > SIGNED_WAIVER_MAX_BYTES) return "Attach a file of 5 MB or less"
  return null
}

/** What the wizard sends at submit. The path is checked again on the server; the name is only shown to staff. */
export const signedWaiverSubmissionSchema = z.object({
  path: z.string().min(1).max(300),
  name: z.string().trim().min(1, "The waiver needs a file name").max(255, "Rename the waiver to 255 characters or fewer"),
})

export const signedWaiverUploadSchema = z.object({
  contentType: z.string().max(100),
  size: z.number().int().nonnegative(),
})

/** "PDF", or "Image" for a photo of the signed paper, from the stored path (its extension is the checked type's). */
export function signedWaiverKind(path: string): "PDF" | "Image" {
  return /\.pdf$/i.test(path) ? "PDF" : "Image"
}
