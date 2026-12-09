"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition, type FormEvent } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { Event } from "@/lib/adapters/types"

import { createEventAction, updateEventAction } from "../api/actions"
import { fromZonedInput, toZonedInput } from "../utils/formatEvent"
import { eventSaveErrorMessage } from "./eventErrorMessages"

export type EventFormProps = {
  /** The event being edited; leave out to create one. */
  event?: Event
  /** The organization's categories, offered as suggestions. */
  categories: string[]
}

type Values = {
  title: string
  description: string
  category: string
  location: string
  requirements: string
  starts_at: string
  ends_at: string
  capacity: string
  registration_deadline: string
}

function valuesOf(event?: Event): Values {
  return {
    title: event?.title ?? "",
    description: event?.description ?? "",
    category: event?.category ?? "",
    location: event?.location ?? "",
    requirements: event?.requirements ?? "",
    starts_at: event ? toZonedInput(event.starts_at) : "",
    ends_at: event ? toZonedInput(event.ends_at) : "",
    capacity: event?.capacity == null ? "" : String(event.capacity),
    registration_deadline: event?.registration_deadline ? toZonedInput(event.registration_deadline) : "",
  }
}

type FieldErrors = Partial<Record<keyof Values, string>>

/** What the server takes, or the fields the browser can already tell are wrong. */
function toInput(values: Values): { input: Record<string, unknown> } | { errors: FieldErrors } {
  const errors: FieldErrors = {}

  const startsAt = fromZonedInput(values.starts_at)
  const endsAt = fromZonedInput(values.ends_at)
  const deadline = values.registration_deadline ? fromZonedInput(values.registration_deadline) : null
  if (!startsAt) errors.starts_at = "Enter a start date and time"
  if (!endsAt) errors.ends_at = "Enter an end date and time"
  if (values.registration_deadline && !deadline) errors.registration_deadline = "Enter a date and time, or leave it blank"

  // Whole numbers only: Number("1.5") and Number("1e3") would both pass a looser check.
  const capacityText = values.capacity.trim()
  const capacity = capacityText === "" ? null : /^\d+$/.test(capacityText) ? Number(capacityText) : NaN
  if (Number.isNaN(capacity)) errors.capacity = "Enter a whole number, or leave it blank for no limit"

  if (Object.keys(errors).length > 0) return { errors }
  return {
    input: {
      title: values.title,
      description: values.description,
      category: values.category,
      location: values.location,
      requirements: values.requirements,
      starts_at: startsAt,
      ends_at: endsAt,
      capacity,
      registration_deadline: deadline,
    },
  }
}

const TEXTAREA_CLASS = "max-h-80 wrap-anywhere"

/**
 * Creates an event (as a draft) or edits one. Times are entered on the
 * organization's clock (EVENT_TIME_ZONE), whatever zone the browser is in.
 * The server checks everything again; its field errors show under the fields.
 */
export function EventForm({ event, categories }: EventFormProps) {
  const router = useRouter()
  const [values, setValues] = useState(() => valuesOf(event))
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const cancelHref = event ? `/admin/events/${event.id}` : "/admin/events"

  function set(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    // The message was about the old value.
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
  }

  function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    setFormError(null)

    const prepared = toInput(values)
    if ("errors" in prepared) {
      setFieldErrors(prepared.errors)
      setFormError("Check the highlighted fields.")
      return
    }

    startTransition(async () => {
      const result = event ? await updateEventAction(event.id, prepared.input) : await createEventAction(prepared.input)
      if (!result.ok) {
        if (result.error.type === "validation") {
          const errors: FieldErrors = {}
          for (const [field, messages] of Object.entries(result.error.fieldErrors)) {
            if (messages?.[0]) errors[field as keyof Values] = messages[0]
          }
          setFieldErrors(errors)
        }
        setFormError(eventSaveErrorMessage(result.error))
        return
      }
      router.push(`/admin/events/${result.data.id}`)
      router.refresh()
    })
  }

  function fieldProps(field: keyof Values) {
    const error = fieldErrors[field]
    return {
      id: `event-${field}`,
      name: field,
      value: values[field],
      disabled: pending,
      "aria-invalid": error ? (true as const) : undefined,
      "aria-describedby": [error && `event-${field}-error`, HINTS[field] && `event-${field}-hint`].filter(Boolean).join(" ") || undefined,
    }
  }

  function field(name: keyof Values, label: string, control: React.ReactNode, required = false) {
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={`event-${name}`}>
          {label}
          {required && (
            <span aria-hidden className="text-destructive">
              *
            </span>
          )}
        </Label>
        {control}
        {HINTS[name] && (
          <p id={`event-${name}-hint`} className="text-caption-md text-muted-foreground">
            {HINTS[name]}
          </p>
        )}
        {fieldErrors[name] && (
          <p id={`event-${name}-error`} className="text-body-sm text-destructive">
            {fieldErrors[name]}
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-2xl flex-col gap-6" noValidate>
      {field(
        "title",
        "Title",
        <Input {...fieldProps("title")} maxLength={200} aria-required onChange={(e) => set("title", e.target.value)} />,
        true
      )}

      {field(
        "description",
        "Description",
        <Textarea
          {...fieldProps("description")}
          rows={5}
          maxLength={5000}
          className={TEXTAREA_CLASS}
          onChange={(e) => set("description", e.target.value)}
        />
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        {field(
          "starts_at",
          "Starts",
          <Input
            {...fieldProps("starts_at")}
            type="datetime-local"
            aria-required
            onChange={(e) => set("starts_at", e.target.value)}
          />,
          true
        )}
        {field(
          "ends_at",
          "Ends",
          <Input
            {...fieldProps("ends_at")}
            type="datetime-local"
            aria-required
            onChange={(e) => set("ends_at", e.target.value)}
          />,
          true
        )}
      </div>

      {field(
        "location",
        "Location",
        <Input {...fieldProps("location")} maxLength={500} onChange={(e) => set("location", e.target.value)} />
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        {field(
          "category",
          "Category",
          <>
            <Input
              {...fieldProps("category")}
              maxLength={100}
              list="event-category-options"
              autoComplete="off"
              onChange={(e) => set("category", e.target.value)}
            />
            <datalist id="event-category-options">
              {categories.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
          </>
        )}
        {field(
          "capacity",
          "Capacity",
          <Input
            {...fieldProps("capacity")}
            inputMode="numeric"
            onChange={(e) => set("capacity", e.target.value)}
          />
        )}
      </div>

      {field(
        "registration_deadline",
        "Sign-up deadline",
        <Input
          {...fieldProps("registration_deadline")}
          type="datetime-local"
          className="sm:max-w-xs"
          onChange={(e) => set("registration_deadline", e.target.value)}
        />
      )}

      {field(
        "requirements",
        "Requirements",
        <Textarea
          {...fieldProps("requirements")}
          rows={3}
          maxLength={2000}
          className={TEXTAREA_CLASS}
          onChange={(e) => set("requirements", e.target.value)}
        />
      )}

      {formError && (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : event ? "Save changes" : "Create draft"}
        </Button>
        <Link href={cancelHref} className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
      </div>
    </form>
  )
}

const HINTS: Partial<Record<keyof Values, string>> = {
  starts_at: "All times are Eastern Time.",
  capacity: "Leave blank for no limit.",
  registration_deadline: "Optional. Sign-ups close at the start if this is blank.",
  requirements: "Optional. What volunteers need to bring or know.",
}
