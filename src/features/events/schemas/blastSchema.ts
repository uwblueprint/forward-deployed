import { z } from "zod"

import { BLAST_AUDIENCES } from "../utils/blastAudience"

export const BLAST_SUBJECT_MAX = 200
export const BLAST_BODY_MAX = 10_000

/**
 * A blast as staff write it in Send Blast; the same limits as the database
 * (event_blasts_subject_text, event_blasts_body_text). Leading and trailing
 * spaces are dropped, so a blank subject or message is refused.
 */
export const sendBlastSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(1, "Enter a subject.")
    .max(BLAST_SUBJECT_MAX, `Keep the subject to ${BLAST_SUBJECT_MAX} characters or fewer.`),
  body: z
    .string()
    .trim()
    .min(1, "Write a message.")
    .max(BLAST_BODY_MAX, "Keep the message to 10,000 characters or fewer."),
  audience: z.enum(BLAST_AUDIENCES),
})

export type SendBlastInput = z.input<typeof sendBlastSchema>
