import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import type { Result } from "@/lib/result"
import { backendError, type BackendError } from "@/lib/server-errors"
import type { Database, Json } from "@/lib/supabase/database.types"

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

/**
 * An application's answers, labelled with the questions as they were asked
 * and each question's helper text as it reads now. Staff reads only; a failed
 * lookup is logged under `context`.
 */
export async function readApplicationAnswers(
  supabase: SupabaseClient<Database>,
  application: { questions: Json; responses: Json },
  context: string
): Promise<Result<ApplicationAnswer[], BackendError>> {
  const responses = responsesObject(application.responses)
  let questions = questionSnapshot(application.questions)
  const answeredIds = answeredQuestionIds(responses)
  // An application with no snapshot was either asked nothing or saved before
  // snapshots existed. Only the second kind has answers, so the current
  // questions are looked up just to label those.
  if (questions.length === 0 && answeredIds.length > 0) {
    const { data, error } = await supabase
      .from("custom_fields")
      .select("id, field_name, field_type")
      .in("id", answeredIds)
      .eq("entity_type", "application")
      .order("position")
      .order("id")
    if (error) return { ok: false, error: backendError(context, error) }
    questions = data ?? []
  }

  const answers = labelAnswers(questions, responses)
  if (answers.length === 0) return { ok: true, data: answers }
  // The snapshot keeps no helper text; it comes from the questions as they are now.
  const { data, error } = await supabase
    .from("custom_fields")
    .select("id, description")
    .in(
      "id",
      answers.map((answer) => answer.questionId)
    )
  if (error) return { ok: false, error: backendError(context, error) }
  return { ok: true, data: withQuestionDescriptions(answers, data ?? []) }
}
