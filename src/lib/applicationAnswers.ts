import { z } from "zod"

import type { Json } from "@/lib/supabase/database.types"

/** One answer on an application, labelled with the question as it was asked. */
export interface ApplicationAnswer {
  questionId: string
  question: string
  fieldType: string
  /** Null when the question was left blank. */
  answer: Json | null
  /** The question's helper text as it reads now, when it has one (the snapshot doesn't keep it). */
  description?: string | null
}

/** A question as `applications.questions` snapshots it when the application is saved. */
export type QuestionSnapshot = { id: string; field_name: string; field_type: string }

/** The questions saved with an application; anything malformed is skipped. */
export function questionSnapshot(value: Json): QuestionSnapshot[] {
  if (!Array.isArray(value)) return []
  return value.filter(
    (q): q is QuestionSnapshot =>
      typeof q === "object" &&
      q !== null &&
      !Array.isArray(q) &&
      typeof q.id === "string" &&
      typeof q.field_name === "string" &&
      typeof q.field_type === "string"
  )
}

/** `applications.responses` as an object keyed by question id. */
export function responsesObject(value: Json): Record<string, Json | undefined> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : {}
}

/** Ids of the questions that have an answer. Keys that aren't question ids are ignored. */
export function answeredQuestionIds(responses: Record<string, Json | undefined>): string[] {
  // guid, not uuid: Postgres accepts ids that aren't RFC 4122 variants.
  return Object.keys(responses).filter((key) => z.guid().safeParse(key).success)
}

/** Each question in order with its answer, or null where it was left blank. */
export function labelAnswers(
  questions: QuestionSnapshot[],
  responses: Record<string, Json | undefined>
): ApplicationAnswer[] {
  return questions.map((q) => ({
    questionId: q.id,
    question: q.field_name,
    fieldType: q.field_type,
    answer: responses[q.id] ?? null,
  }))
}

/** An answer as text: "Yes"/"No", a list joined with commas, or "No answer". */
export function formatAnswer(answer: Json | null): string {
  if (answer === null || answer === "" || (Array.isArray(answer) && answer.length === 0)) return "No answer"
  if (typeof answer === "boolean") return answer ? "Yes" : "No"
  if (Array.isArray(answer)) return answer.map(String).join(", ")
  return String(answer)
}

/**
 * The answers with each question's helper text, from the questions as they
 * are now (`custom_fields` rows). A question that has none, or is gone, gets
 * null.
 */
export function withQuestionDescriptions(
  answers: ApplicationAnswer[],
  questions: { id: string; description: string | null }[]
): ApplicationAnswer[] {
  const byId = new Map(questions.map((question) => [question.id, question.description?.trim() || null]))
  return answers.map((answer) => ({ ...answer, description: byId.get(answer.questionId) ?? null }))
}
