import { z } from "zod"

/**
 * What a server function sends to the browser when the database or another
 * backend fails. The real error (which can name tables, columns and rules)
 * is logged on the server and never returned: a server action's result is
 * visible to anyone who opens the network tab, whatever the screen shows.
 */
export const BACKEND_ERROR_MESSAGE = "Something went wrong. Please try again."

export type BackendError = { type: "backend"; message: string }

/**
 * Logs `error` with where it happened and returns the error that is safe to
 * send to the browser.
 *
 *   if (error) return { ok: false, error: backendError("crm/applicationNotes", error) }
 */
export function backendError(context: string, error: unknown): BackendError {
  console.error(`[${context}]`, error)
  return { type: "backend", message: BACKEND_ERROR_MESSAGE }
}

/** A failed parse as the `validation` error server functions return: the messages by field. */
export function validationFailure<T>(error: z.ZodError<T>) {
  return { ok: false as const, error: { type: "validation" as const, fieldErrors: z.flattenError(error).fieldErrors } }
}
