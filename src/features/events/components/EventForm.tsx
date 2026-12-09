"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { SaveIcon } from "lucide-react"
import { useState, useTransition, type FormEvent } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { Event } from "@/lib/adapters/types"
import { cn } from "@/lib/utils"

import { changeEventStatusAction, createEventAction, updateEventAction } from "../api/actions"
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

type Intent = "save" | "publish"

/**
 * Creates an event or edits one (Figma "Event Management" Create Event). A new
 * event is saved as a draft, or saved and then published in one go. Times are entered on the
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

    // The button that was pressed: "Publish Event" carries value="publish".
    const submitter = (submitEvent.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const intent: Intent = submitter?.value === "publish" ? "publish" : "save"

    const prepared = toInput(values)
    if ("errors" in prepared) {
      setFieldErrors(prepared.errors)
      setFormError("Check the highlighted fields.")
      return
    }
    // Checked before saving, so a refused publish doesn't leave a surprise draft behind.
    if (intent === "publish" && new Date(prepared.input.starts_at as string).getTime() <= Date.now()) {
      setFieldErrors({ starts_at: "Choose a start in the future to publish, or save it as a draft" })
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
      // If publishing fails the draft is already saved; its page shows the status and the way forward.
      if (intent === "publish") await changeEventStatusAction(result.data.id, "published")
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

  /** A date box and a time box that together hold one "YYYY-MM-DDTHH:mm" value. */
  function dateTime(name: "starts_at" | "ends_at", label: string) {
    const [date = "", time = ""] = values[name].split("T")
    const error = fieldErrors[name]
    const describedBy = [error && `event-${name}-error`, HINTS[name] && `event-${name}-hint`].filter(Boolean).join(" ")
    const part = (kind: "date" | "time", value: string, onChange: (next: string) => void, className: string) => (
      <div className={cn("flex flex-col gap-2", className)}>
        <Label htmlFor={`event-${name}-${kind}`}>
          {label} {kind}
          <span aria-hidden className="text-destructive">
            *
          </span>
        </Label>
        <Input
          id={`event-${name}-${kind}`}
          type={kind}
          value={value}
          disabled={pending}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    )
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {part("date", date, (next) => set(name, `${next}T${time}`), "w-44")}
          {part("time", time, (next) => set(name, `${date}T${next}`), "w-32")}
        </div>
        {HINTS[name] && (
          <p id={`event-${name}-hint`} className="text-caption-md text-muted-foreground">
            {HINTS[name]}
          </p>
        )}
        {error && (
          <p id={`event-${name}-error`} className="text-body-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" noValidate>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-5 rounded-xl border bg-card p-4">
          {field(
            "capacity",
            "Event Capacity",
            <Input {...fieldProps("capacity")} inputMode="numeric" onChange={(e) => set("capacity", e.target.value)} />
          )}
          {field(
            "registration_deadline",
            "Registration End",
            <Input
              {...fieldProps("registration_deadline")}
              type="datetime-local"
              onChange={(e) => set("registration_deadline", e.target.value)}
            />
          )}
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
        </div>

        <div className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 md:p-5">
          <div className="flex flex-col gap-2">
            <Input
              {...fieldProps("title")}
              aria-label="Event Name"
              aria-required
              placeholder="Event Name"
              maxLength={200}
              className="h-auto border-0 bg-transparent px-0 text-header-md shadow-none focus-visible:ring-0 md:text-header-md"
              onChange={(e) => set("title", e.target.value)}
            />
            {fieldErrors.title && (
              <p id="event-title-error" className="text-body-sm text-destructive">
                {fieldErrors.title}
              </p>
            )}
          </div>

          {dateTime("starts_at", "Start")}
          {dateTime("ends_at", "End")}

          {field(
            "location",
            "Location",
            <Input {...fieldProps("location")} maxLength={500} onChange={(e) => set("location", e.target.value)} />
          )}

          {field(
            "description",
            "Event Description",
            <Textarea
              {...fieldProps("description")}
              rows={4}
              maxLength={5000}
              placeholder="Event description here..."
              className={TEXTAREA_CLASS}
              onChange={(e) => set("description", e.target.value)}
            />
          )}

          {field(
            "requirements",
            "Requirements",
            <Textarea
              {...fieldProps("requirements")}
              rows={3}
              maxLength={2000}
              placeholder="Have requirements to attend this event?"
              className={TEXTAREA_CLASS}
              onChange={(e) => set("requirements", e.target.value)}
            />
          )}
        </div>
      </div>

      {formError && (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Link href={cancelHref} className={buttonVariants({ variant: "ghost" })}>
          Cancel
        </Link>
        {event ? (
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        ) : (
          <>
            <Button type="submit" variant="outline" disabled={pending}>
              <SaveIcon aria-hidden data-icon="inline-start" />
              Save as Draft
            </Button>
            <Button type="submit" value="publish" disabled={pending}>
              Publish Event
            </Button>
          </>
        )}
      </div>
    </form>
  )
}

const HINTS: Partial<Record<keyof Values, string>> = {
  starts_at: "All times are Eastern Time.",
  capacity: "Leave blank for no limit.",
  registration_deadline: "Optional. Registration closes at the start if this is blank.",
}
