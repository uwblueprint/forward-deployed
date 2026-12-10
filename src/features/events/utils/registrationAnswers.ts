import type { Json } from "@/lib/supabase/database.types"

import type { EventRegistration } from "../api/eventRegistrations"

export type RegistrationAnswer = {
  questionId: string
  question: string
  /** Null when the volunteer left an optional question blank. For a file, what kind of file it is ("PDF file"). */
  answer: string | null
  /** A file upload: open it through the staff file link, never by its stored path. */
  isFile?: true
}

type Snapshot = { id: string; field_name: string; field_type?: Json }

function asSnapshot(value: Json): Snapshot[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (q): q is Snapshot =>
      typeof q === "object" && q !== null && !Array.isArray(q) && typeof q.id === "string" && typeof q.field_name === "string"
  )
}

function answerText(value: Json | undefined): string | null {
  if (value === undefined || value === null) return null
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (Array.isArray(value)) return value.length === 0 ? null : value.map(String).join(", ")
  const text = String(value)
  return text.trim() === "" ? null : text
}

/** "PDF file" from a stored path like "{volunteer}/{uuid}.pdf"; the stored name is generated, so only its type says anything. */
function fileKind(path: string): string {
  const extension = /\.([a-z0-9]{1,8})$/i.exec(path)?.[1]
  return extension ? `${extension.toUpperCase()} file` : "Uploaded file"
}

/**
 * A sign-up's answers, labelled with the questions as they were asked when the
 * volunteer registered (the row's own snapshot), in the order they were asked.
 */
export function registrationAnswers(
  registration: Pick<EventRegistration, "questions" | "custom_responses">
): RegistrationAnswer[] {
  const responses =
    typeof registration.custom_responses === "object" &&
    registration.custom_responses !== null &&
    !Array.isArray(registration.custom_responses)
      ? registration.custom_responses
      : {}
  return asSnapshot(registration.questions).map((question) => {
    const value = responses[question.id]
    if (question.field_type === "file") {
      return typeof value === "string" && value.trim() !== ""
        ? { questionId: question.id, question: question.field_name, answer: fileKind(value), isFile: true as const }
        : { questionId: question.id, question: question.field_name, answer: null }
    }
    return { questionId: question.id, question: question.field_name, answer: answerText(value) }
  })
}
