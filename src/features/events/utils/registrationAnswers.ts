import type { Json } from "@/lib/supabase/database.types"

import type { EventRegistration } from "../api/eventRegistrations"

export type RegistrationAnswer = {
  questionId: string
  question: string
  /** Null when the volunteer left an optional question blank. */
  answer: string | null
}

type Snapshot = { id: string; field_name: string }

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
  return asSnapshot(registration.questions).map((question) => ({
    questionId: question.id,
    question: question.field_name,
    answer: answerText(responses[question.id]),
  }))
}
