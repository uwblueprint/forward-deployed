import { z } from "zod"

import { customFieldCreateSchema, customFieldOrderSchema, customFieldUpdateSchema } from "../schemas/settingsSchema"
import {
  fromDatabaseError,
  getAdminContext,
  getStaffContext,
  toCustomQuestion,
  type CustomQuestion,
  type SettingsError,
  type SettingsResult,
} from "./adminContext"

function validationError(error: z.ZodError): { ok: false; error: { type: "validation"; fieldErrors: Record<string, string[]> } } {
  return { ok: false, error: { type: "validation", fieldErrors: z.flattenError(error).fieldErrors } }
}

// guid, not uuid: Postgres accepts ids that aren't RFC 4122 variants.
const isId = (id: unknown): id is string => z.guid().safeParse(id).success

/**
 * The caller's organization, for working on the organization's questions
 * (admins only) or one event's (any staff: the people who manage events).
 * RLS holds the same line; checking first turns a refusal into not-allowed.
 */
async function questionContext(eventId: string | null | undefined) {
  if (!eventId) return getAdminContext()

  const context = await getStaffContext()
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  // The event must be one of the organization's (and visible to the caller).
  const { data: event, error } = await supabase
    .from("events")
    .select("id")
    .eq("id", eventId)
    .eq("organization_id", organizationId)
    .maybeSingle()
  if (error) return { ok: false as const, error: fromDatabaseError(error) }
  if (!event) return { ok: false as const, error: { type: "not-found" } as SettingsError }
  return context
}

/**
 * For an edit or removal by id: admins may change any question of their
 * organization; managers only an event's. Returns the context, or why not.
 */
async function contextForQuestion(id: string) {
  const context = await getStaffContext()
  if (!context.ok) return context
  if (context.data.role === "admin") return context

  const { supabase, organizationId } = context.data
  const { data: question, error } = await supabase
    .from("custom_fields")
    .select("event_id")
    .eq("id", id)
    .eq("organization_id", organizationId)
    .maybeSingle()
  if (error) return { ok: false as const, error: fromDatabaseError(error) }
  if (!question) return { ok: false as const, error: { type: "not-found" } as SettingsError }
  if (!question.event_id) return { ok: false as const, error: { type: "not-allowed" } as SettingsError }
  return context
}

/**
 * Plain server-side functions - not Server Actions. Call them from inside a
 * Server Action; do not add "use server" to this file.
 *
 * The organization's questions are admin-only, like the custom_fields RLS; an
 * event's own registration questions (`eventId`) are for any staff of its
 * organization. Old answers keep the questions as they were asked (the
 * `questions` snapshot on applications and registrations), so editing or
 * removing a question never changes them.
 */

/** Adds a question to the end of its list: the organization's, or the event's. */
export async function createCustomField(input: unknown): Promise<SettingsResult<CustomQuestion>> {
  const parsed = customFieldCreateSchema.safeParse(input)
  if (!parsed.success) return validationError(parsed.error)

  const eventId = parsed.data.eventId ?? null
  const context = await questionContext(eventId)
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const lastQuery = supabase
    .from("custom_fields")
    .select("position")
    .eq("organization_id", organizationId)
    .eq("entity_type", parsed.data.entityType)
  // Organization-wide lists leave out every event's own questions.
  const { data: last, error: lastError } = await (eventId ? lastQuery.eq("event_id", eventId) : lastQuery.is("event_id", null))
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (lastError) return { ok: false, error: fromDatabaseError(lastError) }

  const { data, error } = await supabase
    .from("custom_fields")
    .insert({
      organization_id: organizationId,
      entity_type: parsed.data.entityType,
      field_name: parsed.data.fieldName,
      field_type: parsed.data.fieldType,
      required: parsed.data.required,
      options: parsed.data.options,
      description: parsed.data.description,
      position: (last?.position ?? -1) + 1,
      ...(eventId ? { event_id: eventId } : {}),
    })
    .select("*")
    .single()

  if (error) return { ok: false, error: fromDatabaseError(error) }

  return { ok: true, data: toCustomQuestion(data) }
}

/** Changes a question's wording, helper text, type, whether it's required, and its options. */
export async function updateCustomField(id: string, input: unknown): Promise<SettingsResult<CustomQuestion>> {
  const parsed = customFieldUpdateSchema.safeParse(input)
  if (!parsed.success) return validationError(parsed.error)
  if (!isId(id)) return { ok: false, error: { type: "not-found" } }

  const context = await contextForQuestion(id)
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const { data, error } = await supabase
    .from("custom_fields")
    .update({
      field_name: parsed.data.fieldName,
      field_type: parsed.data.fieldType,
      required: parsed.data.required,
      options: parsed.data.options,
      description: parsed.data.description,
    })
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("*")
    .maybeSingle()

  if (error) return { ok: false, error: fromDatabaseError(error) }
  if (!data) return { ok: false, error: { type: "not-found" } }

  return { ok: true, data: toCustomQuestion(data) }
}

export async function deleteCustomField(id: string): Promise<SettingsResult<{ id: string }>> {
  if (!isId(id)) return { ok: false, error: { type: "not-found" } }

  const context = await contextForQuestion(id)
  if (!context.ok) return context
  const { supabase, organizationId } = context.data

  const { data, error } = await supabase
    .from("custom_fields")
    .delete()
    .eq("id", id)
    .eq("organization_id", organizationId)
    .select("id")
    .maybeSingle()

  if (error) return { ok: false, error: fromDatabaseError(error) }
  if (!data) return { ok: false, error: { type: "not-found" } }

  return { ok: true, data }
}

/**
 * Puts one list of questions in the given order: the organization's
 * application or registration questions, or one event's (`eventId`). `ids`
 * must be exactly that list; if someone added or removed one since the page
 * loaded, nothing changes and the caller should reload.
 */
export async function reorderCustomFields(input: unknown): Promise<SettingsResult<{ ids: string[] }>> {
  const parsed = customFieldOrderSchema.safeParse(input)
  if (!parsed.success) return validationError(parsed.error)
  const { entityType, ids, eventId } = parsed.data

  const context = eventId ? await getStaffContext() : await getAdminContext()
  if (!context.ok) return context
  const { supabase } = context.data

  // One database call that reorders all of them or none (see
  // supabase/migrations/20261210010000_event_registration_questions.sql).
  const { error } = await supabase.rpc("reorder_custom_fields", {
    target_entity_type: entityType,
    ordered_ids: ids,
    ...(eventId ? { target_event_id: eventId } : {}),
  })

  if (error?.code === "22023") {
    return {
      ok: false,
      error: { type: "validation", fieldErrors: { ids: ["The questions changed since this page loaded. Reload and try again."] } },
    }
  }
  if (error) return { ok: false, error: fromDatabaseError(error) }

  return { ok: true, data: { ids } }
}
