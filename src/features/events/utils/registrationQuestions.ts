// The registration form's rules, shared by the event page (client) and
// registerForEvent (server). Pure, so both sides import it.
import { validateCustomFieldAnswers, type CustomField, type CustomFieldAnswersResult } from "@/lib/customFieldAnswers"
import type { Json } from "@/lib/supabase/database.types"
import { isUploadPath } from "@/lib/uploads"

/** What a file answer or a signed waiver may be: the buckets' own lists, with the extension we store it under. */
export const REGISTRATION_FILE_TYPES = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const

export type RegistrationFileType = keyof typeof REGISTRATION_FILE_TYPES

/** 5 MB, the registration-files and signed-waivers buckets' limit. */
export const REGISTRATION_FILE_MAX_BYTES = 5 * 1024 * 1024

/** What the file picker offers. */
export const REGISTRATION_FILE_ACCEPT = Object.keys(REGISTRATION_FILE_TYPES).join(",")

/** Where a sign-up's files go: answers to file questions, and the signed waiver. */
export const REGISTRATION_UPLOAD_BUCKETS = { answer: "registration-files", waiver: "signed-waivers" } as const

export function isRegistrationFileType(type: string): type is RegistrationFileType {
  return Object.hasOwn(REGISTRATION_FILE_TYPES, type)
}

/** Why a chosen file can't be uploaded, or null when it can. */
export function registrationFileProblem(file: { type: string; size: number }): string | null {
  if (!isRegistrationFileType(file.type)) return "Attach a PDF or an image (JPG, PNG or WebP)."
  if (file.size === 0) return "That file is empty. Choose another."
  if (file.size > REGISTRATION_FILE_MAX_BYTES) return "Attach a file of 5 MB or less."
  return null
}

/**
 * The order the database asks them in (private.check_answers): the
 * organization's questions first, then the event's own, each by position.
 */
export function orderRegistrationQuestions(questions: CustomField[]): CustomField[] {
  return [...questions].sort(
    (a, b) =>
      Number(a.event_id !== null) - Number(b.event_id !== null) ||
      a.position - b.position ||
      a.id.localeCompare(b.id)
  )
}

/**
 * validateCustomFieldAnswers, plus `file` questions, whose answer is the
 * uploaded file's storage path. With `ownFolder` (the volunteer's id, known on
 * the server) a file answer must be a name we generated directly inside that
 * folder (src/lib/uploads.ts).
 */
export function validateRegistrationAnswers(
  questions: CustomField[],
  answers: unknown,
  ownFolder?: string
): CustomFieldAnswersResult {
  const files = questions.filter((question) => question.field_type === "file")
  const base = validateCustomFieldAnswers(
    questions.filter((question) => question.field_type !== "file"),
    answers
  )
  const fieldErrors: Record<string, string[]> = base.ok ? {} : { ...base.fieldErrors }
  const data: Record<string, Json> = base.ok ? { ...base.data } : {}
  const source = answers && typeof answers === "object" && !Array.isArray(answers) ? (answers as Record<string, unknown>) : {}

  for (const question of files) {
    const value = source[question.id]
    if (value === undefined || value === null || value === "") {
      if (question.required) fieldErrors[question.id] = [`${question.field_name} is required`]
      continue
    }
    if (typeof value !== "string" || (ownFolder !== undefined && !isUploadPath(value, ownFolder))) {
      fieldErrors[question.id] = [`${question.field_name} has an invalid value`]
      continue
    }
    data[question.id] = value
  }

  return Object.keys(fieldErrors).length > 0 ? { ok: false, fieldErrors } : { ok: true, data }
}

/** The storage paths among the answers to `file` questions. */
export function fileAnswerPaths(questions: CustomField[], answers: unknown): string[] {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return []
  const source = answers as Record<string, unknown>
  return questions
    .filter((question) => question.field_type === "file")
    .map((question) => source[question.id])
    .filter((value): value is string => typeof value === "string" && value !== "")
}
