import { getUserRole } from "@/features/auth"
import { answeredQuestionIds, questionSnapshot, responsesObject } from "@/lib/applicationAnswers"
import type { Json } from "@/lib/supabase/database.types"
import { getSession } from "@/lib/supabase/session"
import { backendError } from "@/lib/server-errors"
import type { Result } from "@/lib/result"
import { isStaffRole } from "@/lib/roles"

import type { VolunteerDetailsError } from "./volunteerDetails"

export interface AnswerQuestion {
  id: string
  question: string
  fieldType: string
}

export interface VolunteerAnswers {
  /** Every question any latest application answered, in the order first asked. */
  questions: AnswerQuestion[]
  /** Each volunteer's latest application's answers, keyed by volunteer id, then question id. */
  byVolunteer: Record<string, Record<string, Json>>
}

const PAGE_SIZE = 1000

/**
 * Plain server-side function - not a Server Action.
 *
 * Staff-only. What each volunteer answered on their latest application, so
 * the directory can filter on the organization's own questions (Figma
 * "Filters" > "Custom fields"). RLS scopes rows to the caller's organization.
 */
export async function listVolunteerAnswers(): Promise<Result<VolunteerAnswers, VolunteerDetailsError>> {
  const { supabase, user } = await getSession()
  if (!user) return { ok: false, error: { type: "unauthenticated" } }

  const role = await getUserRole(user)
  if (!isStaffRole(role)) return { ok: false, error: { type: "forbidden" } }

  // Newest first, so the first row seen for a volunteer is their latest. The
  // API caps rows per request, so read every page.
  const page = (from: number) =>
    supabase
      .from("applications")
      .select("id, volunteer_id, questions, responses")
      .order("submitted_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1)

  const rows: NonNullable<Awaited<ReturnType<typeof page>>["data"]> = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from)
    if (error) return { ok: false, error: backendError("volunteers/volunteerAnswers", error) }
    rows.push(...data)
    if (data.length < PAGE_SIZE) break
  }

  const questions = new Map<string, AnswerQuestion>()
  const unlabelled = new Set<string>()
  const byVolunteer: Record<string, Record<string, Json>> = {}

  for (const row of rows) {
    if (byVolunteer[row.volunteer_id]) continue
    const responses = responsesObject(row.responses)
    const answers: Record<string, Json> = {}
    for (const [id, value] of Object.entries(responses)) if (value !== undefined) answers[id] = value
    byVolunteer[row.volunteer_id] = answers

    const snapshot = questionSnapshot(row.questions)
    for (const q of snapshot) {
      if (!questions.has(q.id)) questions.set(q.id, { id: q.id, question: q.field_name, fieldType: q.field_type })
    }
    for (const id of answeredQuestionIds(responses)) if (!snapshot.some((q) => q.id === id)) unlabelled.add(id)
  }

  // Answers saved before applications kept a snapshot of their questions:
  // label them with the questions as they are now.
  const missing = [...unlabelled].filter((id) => !questions.has(id))
  if (missing.length > 0) {
    const { data, error } = await supabase
      .from("custom_fields")
      .select("id, field_name, field_type")
      .in("id", missing)
      .eq("entity_type", "application")
    if (error) return { ok: false, error: backendError("volunteers/volunteerAnswers", error) }
    for (const q of data ?? []) questions.set(q.id, { id: q.id, question: q.field_name, fieldType: q.field_type })
  }

  return { ok: true, data: { questions: [...questions.values()], byVolunteer } }
}
