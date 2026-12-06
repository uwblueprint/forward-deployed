import type { Json, Tables } from "@/lib/supabase/database.types"
import { isPlainObject } from "@/lib/isPlainObject"

export type CustomField = Tables<"custom_fields">

export type CustomFieldAnswersResult =
  | { ok: true; data: Record<string, Json> }
  | { ok: false; fieldErrors: Record<string, string[]> }

function optionStrings(options: Json): string[] {
  return Array.isArray(options) ? options.filter((option): option is string => typeof option === "string") : []
}

// Blank text (empty, or only spaces and line breaks) is no answer. Matches the database's check.
function isEmpty(value: unknown): boolean {
  if (typeof value === "string") return value.trim() === ""
  return value === undefined || value === null || (Array.isArray(value) && value.length === 0)
}

/** A real YYYY-MM-DD date, like a date input sends. Matches the database's check. */
function isCalendarDate(value: string): boolean {
  // Postgres has no year 0000.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** True when `value` is a valid answer for `field`, ignoring whether it was required. */
function matchesFieldType(field: CustomField, value: unknown): boolean {
  switch (field.field_type) {
    case "text":
    case "textarea":
      return typeof value === "string"
    case "number":
      return typeof value === "number" && Number.isFinite(value)
    case "date":
      return typeof value === "string" && isCalendarDate(value)
    case "checkbox":
      return typeof value === "boolean"
    case "select":
      return typeof value === "string" && optionStrings(field.options).includes(value)
    case "multiselect": {
      const allowed = optionStrings(field.options)
      return Array.isArray(value) && value.every((item) => typeof item === "string" && allowed.includes(item))
    }
    default:
      return false
  }
}

/**
 * Validates a submitted `responses`/`custom_responses` payload against an
 * organization's `custom_fields` definitions for one entity type
 * (`application` or `registration` - see supabase/migrations/20261027220355_create_tables.sql).
 * Answers are keyed by `custom_fields.id`, per that table's `responses`
 * column comment.
 *
 * Only configured fields are read from `answers`; unrecognized keys are
 * dropped rather than stored, since they don't correspond to a question the
 * organization actually asked.
 */
export function validateCustomFieldAnswers(fields: CustomField[], answers: unknown): CustomFieldAnswersResult {
  const source: Record<string, unknown> = isPlainObject(answers) ? answers : {}

  const fieldErrors: Record<string, string[]> = {}
  const data: Record<string, Json> = {}

  for (const field of fields) {
    const value = source[field.id]

    if (isEmpty(value)) {
      if (field.required) {
        fieldErrors[field.id] = [`${field.field_name} is required`]
      }
      continue
    }

    if (!matchesFieldType(field, value)) {
      fieldErrors[field.id] = [`${field.field_name} has an invalid value`]
      continue
    }

    data[field.id] = value as Json
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors }
  }

  return { ok: true, data }
}
