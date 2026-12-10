import { z } from "zod"

import { isCalendarDay } from "../utils/formatEvent"

// Blank optional text is stored as null, not "".
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null)

const timestamp = z.iso.datetime({ offset: true })

// A file already uploaded through prepareEventFileUpload. The server checks it
// is one of its own uploads in the caller's organization before saving it.
const storedFilePath = z
  .string()
  .trim()
  .max(300)
  .nullish()
  .transform((value) => value || null)

/**
 * The event fields staff can set. Status is left out: lifecycle transitions
 * have their own rules (FOR-80), so new events start as drafts. Location is
 * required, as in the Figma create form; the column stays nullable, so older
 * events without one still read as "Location to be announced".
 */
export const eventFieldsSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(200),
  description: optionalText(5000),
  category: optionalText(100),
  location: z.string().trim().min(1, "Enter a location").max(500),
  requirements: optionalText(2000),
  starts_at: timestamp,
  ends_at: timestamp,
  capacity: z.number().int().positive("Capacity must be at least 1").nullish().transform((v) => v ?? null),
  registration_deadline: timestamp.nullish().transform((v) => v ?? null),
  host_name: optionalText(200),
  additional_directions: optionalText(2000),
  // Left out means the database default (off) on create, and unchanged on edit.
  requires_approval: z.boolean().optional(),
  waitlist_enabled: z.boolean().optional(),
  cover_image_path: storedFilePath,
  waiver_path: storedFilePath,
})

export type EventFields = z.output<typeof eventFieldsSchema>

type EventDates = Pick<EventFields, "starts_at" | "ends_at" | "registration_deadline">

/**
 * The events table's date check constraints, reported per field. The
 * constraints stay the source of truth; this just names the field. Edits run
 * it on the stored dates merged with the changed ones.
 */
export function eventDateErrors(event: EventDates): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  const startsAt = Date.parse(event.starts_at)
  if (Date.parse(event.ends_at) <= startsAt) {
    errors.ends_at = ["End must be after the start"]
  }
  if (event.registration_deadline && Date.parse(event.registration_deadline) > startsAt) {
    errors.registration_deadline = ["Registration deadline can't be after the start"]
  }
  return errors
}

/**
 * Why a new capacity can't be saved over the sign-ups already in place, or
 * null. Only a change is checked: a limit that is already below the count
 * (staff accepted someone past it) doesn't block unrelated edits. No limit is
 * always fine. The form's Event Capacity dialog and updateEvent share it.
 */
export function capacityBelowRegisteredError(
  capacity: number | null | undefined,
  saved: { capacity: number | null; registration_count?: number | null }
): string | null {
  const registered = saved.registration_count ?? 0
  if (capacity == null || capacity === saved.capacity || capacity >= registered) return null
  // A capacity is at least 1, so this only happens with two or more registered.
  return `${registered} volunteers are already registered. Choose ${registered} or more, or cancel sign-ups first.`
}

export const eventSchema = eventFieldsSchema.superRefine((event, ctx) => {
  for (const [field, messages] of Object.entries(eventDateErrors(event))) {
    for (const message of messages) ctx.addIssue({ code: "custom", path: [field], message })
  }
})

/** An edit: any subset of fields. Omitted fields are left as they are; null clears one. */
export const eventUpdateSchema = eventFieldsSchema.partial()

// -----------------------------------------------------------------------------
// Registration questions asked for one event (custom_fields with event_id set)
// -----------------------------------------------------------------------------

/** Every type a question can have; the database's custom_fields_field_type_check. */
export const EVENT_QUESTION_TYPES = ["text", "textarea", "select", "multiselect", "file", "number", "date", "checkbox"] as const
export type EventQuestionType = (typeof EVENT_QUESTION_TYPES)[number]

/** Only these types have options to pick from. */
export const QUESTION_TYPES_WITH_OPTIONS: readonly EventQuestionType[] = ["select", "multiselect"]

// Same limits as the organization's questions (Settings) and the database:
// 500 characters for the question and its helper text, at most 100 options of 200.
const optionList = z
  .array(z.string().trim().min(1, "An option can't be blank").max(200, "Keep each option to 200 characters or fewer"))
  .max(100, "Keep it to 100 options or fewer")
  .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length, {
    message: "Each option can only appear once",
  })

export const eventQuestionSchema = z
  .object({
    /** Set for a question that's already saved; left out for a new one. */
    id: z.guid().optional(),
    fieldName: z.string().trim().min(1, "Enter the question").max(500, "Keep the question to 500 characters or fewer"),
    fieldType: z.enum(EVENT_QUESTION_TYPES, "Pick a question type"),
    required: z.boolean(),
    description: z
      .string()
      .trim()
      .max(500, "Keep the helper text to 500 characters or fewer")
      .nullish()
      .transform((value) => value || null),
    options: optionList.default([]),
  })
  .superRefine((question, ctx) => {
    if (QUESTION_TYPES_WITH_OPTIONS.includes(question.fieldType) && question.options.length === 0) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least one option" })
    }
  })
  // Options left over from switching a question's type are dropped rather than refused.
  .transform((question) =>
    QUESTION_TYPES_WITH_OPTIONS.includes(question.fieldType) ? question : { ...question, options: [] }
  )

export type EventQuestionInput = z.input<typeof eventQuestionSchema>
export type EventQuestionDraft = z.output<typeof eventQuestionSchema>

export const eventQuestionListSchema = z.array(eventQuestionSchema).max(50, "Keep it to 50 questions or fewer")

// -----------------------------------------------------------------------------
// Roles (event_roles)
// -----------------------------------------------------------------------------

export const eventRoleSchema = z.object({
  id: z.guid().optional(),
  name: z.string().trim().min(1, "Enter the role's name").max(100, "Keep the role's name to 100 characters or fewer"),
  /** Null: no limit beyond the event's own capacity. */
  spots: z
    .number()
    .int("Enter a whole number of spots")
    .positive("Spots must be at least 1")
    .max(10000, "Keep it to 10,000 spots or fewer")
    .nullish()
    .transform((value) => value ?? null),
})

export type EventRoleInput = z.input<typeof eventRoleSchema>
export type EventRoleDraft = z.output<typeof eventRoleSchema>

export const eventRoleListSchema = z
  .array(eventRoleSchema)
  .max(50, "Keep it to 50 roles or fewer")
  // The database keeps role names unique per event; case is ignored here so "Driver" and "driver" don't both appear.
  .refine((roles) => new Set(roles.map((role) => role.name.toLowerCase())).size === roles.length, {
    message: "Each role can only appear once",
  })

// -----------------------------------------------------------------------------
// Attached documents (event_documents)
// -----------------------------------------------------------------------------

export const eventDocumentSchema = z
  .object({
    /** Set for a document that's already attached. */
    id: z.guid().optional(),
    title: z.string().trim().min(1, "Enter the document's title").max(200, "Keep the title to 200 characters or fewer"),
    /** A new upload's storage path, from prepareEventFileUpload. */
    path: z.string().trim().max(300).optional(),
  })
  .refine((document) => Boolean(document.id || document.path), { message: "Attach the file again" })

export type EventDocumentInput = z.input<typeof eventDocumentSchema>
export type EventDocumentDraft = z.output<typeof eventDocumentSchema>

export const eventDocumentListSchema = z.array(eventDocumentSchema).max(20, "Keep it to 20 documents or fewer")

// -----------------------------------------------------------------------------
// Repeats (event_series)
// -----------------------------------------------------------------------------

export const EVENT_REPEAT_FREQUENCIES = ["daily", "weekly", "biweekly", "monthly"] as const
export type EventRepeatFrequency = (typeof EVENT_REPEAT_FREQUENCIES)[number]

/** The database's limit on events in one series, however it ends. */
export const MAX_SERIES_EVENTS = 52

/**
 * How a new event repeats: from its own date and time, until a day (on the
 * organization's clock, inclusive) or for a number of events counting the
 * first. Exactly one of the two.
 */
export const eventRepeatSchema = z
  .object({
    frequency: z.enum(EVENT_REPEAT_FREQUENCIES, "Pick how often it repeats"),
    untilDate: z
      .string()
      .refine(isCalendarDay, "Enter the date the repeats end")
      .optional(),
    count: z
      .number()
      .int("Enter a whole number of events")
      .min(2, "Repeat at least twice")
      .max(MAX_SERIES_EVENTS, `A series can have at most ${MAX_SERIES_EVENTS} events`)
      .optional(),
  })
  .refine((repeat) => (repeat.untilDate === undefined) !== (repeat.count === undefined), {
    message: "Choose an end date or a number of events",
    path: ["untilDate"],
  })

export type EventRepeat = z.output<typeof eventRepeatSchema>

/** What a create takes besides the event's own fields. Each is saved once the event exists. */
export const eventCreateExtrasSchema = z.object({
  repeat: eventRepeatSchema.nullish().transform((value) => value ?? null),
  questions: eventQuestionListSchema.optional(),
  roles: eventRoleListSchema.optional(),
  documents: eventDocumentListSchema.optional(),
})

/** What an edit takes besides the event's own fields: each list, when given, replaces the saved one. */
export const eventUpdateExtrasSchema = eventCreateExtrasSchema.omit({ repeat: true })
