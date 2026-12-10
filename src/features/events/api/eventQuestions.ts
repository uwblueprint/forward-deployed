import type { SupabaseClient } from "@supabase/supabase-js"
import { z } from "zod"

import { backendError } from "@/lib/server-errors"
import type { Database, Tables } from "@/lib/supabase/database.types"

import { EVENT_QUESTION_TYPES, type EventQuestionDraft, type EventQuestionType } from "../schemas/eventSchema"
import type { EventMutationResult } from "./manageEvents"
import { requireEventStaff } from "./staffContext"

const CONTEXT = "events/eventQuestions"
// What the database reports when the ids handed to reorder_custom_fields aren't exactly the event's questions.
const STALE_ORDER = "22023"

/** A registration question as the event form shows it. */
export interface EventQuestion {
  id: string
  /** Null for the organization's own questions, asked at every event. */
  eventId: string | null
  fieldName: string
  fieldType: EventQuestionType
  required: boolean
  options: string[]
  /** Helper text shown under the question. */
  description: string | null
  position: number
}

/** What a volunteer is asked when they sign up: the organization's questions first, then the event's. */
export interface RegistrationQuestions {
  organization: EventQuestion[]
  event: EventQuestion[]
}

export function toEventQuestion(field: Tables<"custom_fields">): EventQuestion {
  return {
    id: field.id,
    eventId: field.event_id,
    fieldName: field.field_name,
    // The database only allows the known types.
    fieldType: (EVENT_QUESTION_TYPES as readonly string[]).includes(field.field_type)
      ? (field.field_type as EventQuestionType)
      : "text",
    required: field.required,
    options: Array.isArray(field.options) ? field.options.filter((item): item is string => typeof item === "string") : [],
    description: field.description,
    position: field.position,
  }
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action or a Server Component; do not add "use server" to this file.
 *
 * Staff-only. The registration questions for the event form: the
 * organization's own (event_id null, edited in Settings) and, when an event
 * is given, that event's. RLS limits both to the caller's organization.
 */
export async function getRegistrationQuestions(eventId?: string): Promise<EventMutationResult<RegistrationQuestions>> {
  if (eventId !== undefined && !z.guid().safeParse(eventId).success) return { ok: false, error: { type: "not-found" } }

  const staff = await requireEventStaff(CONTEXT)
  if (!staff.ok) return staff
  const { supabase, organizationId } = staff.data

  const organizationQuery = supabase
    .from("custom_fields")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("entity_type", "registration")
    .is("event_id", null)
    .order("position")
    .order("id")
  const eventQuery = eventId
    ? supabase
        .from("custom_fields")
        .select("*")
        .eq("organization_id", organizationId)
        .eq("entity_type", "registration")
        .eq("event_id", eventId)
        .order("position")
        .order("id")
    : null

  const [organization, event] = await Promise.all([organizationQuery, eventQuery])
  if (organization.error) return { ok: false, error: backendError(CONTEXT, organization.error) }
  if (event?.error) return { ok: false, error: backendError(CONTEXT, event.error) }
  return {
    ok: true,
    data: {
      organization: organization.data.map(toEventQuestion),
      event: (event?.data ?? []).map(toEventQuestion),
    },
  }
}

function questionRow(question: EventQuestionDraft) {
  return {
    field_name: question.fieldName,
    field_type: question.fieldType,
    required: question.required,
    options: question.options,
    description: question.description,
  }
}

/**
 * Adds the same questions to each new event (all the dates of a new series
 * get one copy each), in one insert. Throws on a database error.
 */
export async function insertEventQuestions(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  eventIds: string[],
  questions: EventQuestionDraft[]
) {
  if (questions.length === 0 || eventIds.length === 0) return
  const rows = eventIds.flatMap((eventId) =>
    questions.map((question, index) => ({
      ...questionRow(question),
      organization_id: organizationId,
      entity_type: "registration",
      event_id: eventId,
      position: index,
    }))
  )
  const { error } = await supabase.from("custom_fields").insert(rows)
  if (error) throw error
}

/**
 * Makes the event's questions exactly `questions`, in that order: removes
 * the ones left out, saves changes to the rest, adds the new ones, then
 * puts them in order with reorder_custom_fields. Answers already given keep
 * the questions as they were asked (registrations.questions), so this never
 * changes them. An id that isn't one of this event's questions is treated as
 * a new question. Throws on a database error; a reorder that finds the
 * questions changed underneath reports "stale".
 */
export async function syncEventQuestions(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  eventId: string,
  questions: EventQuestionDraft[]
): Promise<"saved" | "stale"> {
  const { data: current, error: readError } = await supabase
    .from("custom_fields")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("event_id", eventId)
  if (readError) throw readError

  const currentIds = new Set((current ?? []).map((row) => row.id))
  const keptIds = new Set(questions.flatMap((question) => (question.id && currentIds.has(question.id) ? [question.id] : [])))
  const removed = [...currentIds].filter((id) => !keptIds.has(id))

  if (removed.length > 0) {
    const { error } = await supabase.from("custom_fields").delete().eq("event_id", eventId).in("id", removed)
    if (error) throw error
  }

  const orderedIds: string[] = []
  for (const [index, question] of questions.entries()) {
    if (question.id && keptIds.has(question.id)) {
      const { error } = await supabase
        .from("custom_fields")
        .update(questionRow(question))
        .eq("id", question.id)
        .eq("event_id", eventId)
      if (error) throw error
      orderedIds.push(question.id)
      continue
    }
    const { data, error } = await supabase
      .from("custom_fields")
      .insert({
        ...questionRow(question),
        organization_id: organizationId,
        entity_type: "registration",
        event_id: eventId,
        position: index,
      })
      .select("id")
      .single()
    if (error) throw error
    orderedIds.push(data.id)
  }

  if (orderedIds.length === 0) return "saved"
  const { error } = await supabase.rpc("reorder_custom_fields", {
    target_entity_type: "registration",
    ordered_ids: orderedIds,
    target_event_id: eventId,
  })
  if (error?.code === STALE_ORDER) return "stale"
  if (error) throw error
  return "saved"
}
