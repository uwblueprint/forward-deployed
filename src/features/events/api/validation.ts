import { z } from "zod"

/** A failed parse as the events functions report it: the messages by field. */
export function invalid<T>(error: z.ZodError<T>) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: z.flattenError(error).fieldErrors } }
}
