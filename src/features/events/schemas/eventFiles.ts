import { z } from "zod"

/** What staff attach to an event: its cover, its documents, its blank waiver. */
export const EVENT_FILE_KINDS = ["cover", "document", "waiver"] as const
export type EventFileKind = (typeof EVENT_FILE_KINDS)[number]

const MB = 1024 * 1024

type EventFileRule = {
  bucket: "event-covers" | "event-documents" | "waivers"
  maxBytes: number
  types: readonly string[]
  /** For the input's accept attribute. */
  accept: string
  /** "Choose …" in messages. */
  description: string
}

/**
 * Each kind's bucket, size limit and file types: the same as the buckets'
 * own limits (supabase/migrations/20261209010000, 20261210020000,
 * 20261210070000), checked first so the reason shows before any upload.
 */
export const EVENT_FILE_RULES: Record<EventFileKind, EventFileRule> = {
  cover: {
    bucket: "event-covers",
    maxBytes: 5 * MB,
    types: ["image/jpeg", "image/png", "image/webp"],
    accept: "image/jpeg,image/png,image/webp",
    description: "a JPEG, PNG or WebP image of 5 MB or less",
  },
  document: {
    bucket: "event-documents",
    maxBytes: 10 * MB,
    types: [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    accept: ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx",
    description: "a PDF, image or Word file of 10 MB or less",
  },
  waiver: {
    bucket: "waivers",
    maxBytes: 5 * MB,
    types: ["application/pdf"],
    accept: "application/pdf",
    description: "a PDF of 5 MB or less",
  },
}

/** A file the browser is about to upload, as it describes itself. */
export const eventFileDescriptionSchema = z.object({
  name: z.string().min(1).max(255),
  type: z.string().max(255),
  size: z.number().int().nonnegative(),
})

export type EventFileDescription = z.input<typeof eventFileDescriptionSchema>

/** Why this file can't be attached as `kind`, or null when it can. */
export function eventFileProblem(kind: EventFileKind, file: EventFileDescription): string | null {
  const rule = EVENT_FILE_RULES[kind]
  if (!rule.types.includes(file.type) || file.size <= 0 || file.size > rule.maxBytes) {
    return `Choose ${rule.description}.`
  }
  return null
}
