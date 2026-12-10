"use client"

import { useRouter } from "next/navigation"
import { ChevronRightIcon, SaveIcon } from "lucide-react"
import { useState, useTransition, type FormEvent } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { Event } from "@/lib/adapters/types"

import { changeEventStatusAction, createEventAction, updateEventAction } from "../api/actions"
import { fromZonedInput, toZonedInput } from "../utils/formatEvent"
import { formatEventDateTime } from "../utils/formatStaffEvent"
import { DateTimeFields } from "./DateTimeFields"
import { eventSaveErrorMessage } from "./eventErrorMessages"
import { capacityError, EventCapacityDialog, EventRegistrationDialog, registrationEndError } from "./EventSettingsDialogs"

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

  if (!values.title.trim()) errors.title = "Enter a title"
  if (!values.location.trim()) errors.location = "Enter a location"
  const startsAt = fromZonedInput(values.starts_at)
  const endsAt = fromZonedInput(values.ends_at)
  if (!startsAt) errors.starts_at = "Enter a start date and time"
  if (!endsAt) errors.ends_at = "Enter an end date and time"
  // The dialogs check these too; a value they accepted can still go stale when the start moves.
  const deadlineProblem = registrationEndError(values.registration_deadline, values.starts_at)
  if (deadlineProblem) errors.registration_deadline = deadlineProblem
  const capacityProblem = values.capacity === "" ? null : capacityError(values.capacity)
  if (capacityProblem) errors.capacity = capacityProblem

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
      capacity: values.capacity === "" ? null : Number(values.capacity),
      registration_deadline: values.registration_deadline ? fromZonedInput(values.registration_deadline) : null,
    },
  }
}

const TEXTAREA_CLASS = "min-h-22.5 max-h-80 text-body-md wrap-anywhere"

type Intent = "save" | "publish"

type SettingsRowProps = {
  title: string
  description: string
  value: string
  error?: string
  errorId: string
  onOpen: () => void
  disabled: boolean
}

// Figma settings card row: title, 12/20 description, chevron; opens its dialog.
function SettingsRow({ title, description, value, error, errorId, onOpen, disabled }: SettingsRowProps) {
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-describedby={error ? errorId : undefined}
        disabled={disabled}
        onClick={onOpen}
        className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors outline-none hover:bg-button-secondary-hover focus-visible:ring-3 focus-visible:ring-ring/50 disabled:text-disabled-foreground"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm text-foreground">{title}</span>
          <span className="text-caption-sm text-muted-foreground">{description}</span>
          <span className="text-caption-sm text-foreground">{value}</span>
        </span>
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {error && (
        <p id={errorId} className="px-3 pb-2 text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function TextField({
  name,
  label,
  required,
  error,
  children,
}: {
  name: keyof Values
  label: string
  required?: boolean
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`event-${name}`} className="gap-0.5">
        {label}
        {required && (
          <span aria-hidden className="text-danger">
            *
          </span>
        )}
      </Label>
      {children}
      {error && (
        <p id={`event-${name}-error`} className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Creates an event or edits one (Figma "Event Management" create form,
 * `1284:73644`). A new event is saved as a draft, or saved and then published
 * in one go. Capacity and the registration end live in dialogs opened from
 * the settings card. Times are entered on the organization's clock
 * (EVENT_TIME_ZONE), whatever zone the browser is in. The server checks
 * everything again; its field errors show under the fields.
 *
 * Not built in this pass: cover image, Require Approval, per-event
 * questions, waitlist, Repeats, Roles and Attach Documents.
 */
export function EventForm({ event, categories }: EventFormProps) {
  const router = useRouter()
  const [values, setValues] = useState(() => valuesOf(event))
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<"capacity" | "registration" | null>(null)
  const [pending, startTransition] = useTransition()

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

  function inputProps(field: keyof Values) {
    const error = fieldErrors[field]
    return {
      id: `event-${field}`,
      name: field,
      value: values[field],
      disabled: pending,
      "aria-invalid": error ? (true as const) : undefined,
      "aria-describedby": error ? `event-${field}-error` : undefined,
    }
  }

  const deadline = values.registration_deadline ? fromZonedInput(values.registration_deadline) : null

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col" noValidate>
      <div className="flex flex-col gap-6 pb-6">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,381px)_minmax(0,1fr)] lg:gap-9">
          <section
            aria-label="Event settings"
            className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
          >
            <SettingsRow
              title="Registration"
              description="Choose when sign-ups close."
              value={deadline ? `Closes ${formatEventDateTime(deadline)}` : "Closes when the event starts"}
              error={fieldErrors.registration_deadline}
              errorId="event-registration_deadline-error"
              disabled={pending}
              onOpen={() => setDialog("registration")}
            />
            <SettingsRow
              title="Event Capacity"
              description="Manage how many volunteers can register."
              value={values.capacity ? `Up to ${values.capacity} volunteers` : "No limit"}
              error={fieldErrors.capacity}
              errorId="event-capacity-error"
              disabled={pending}
              onOpen={() => setDialog("capacity")}
            />
          </section>

          <section
            aria-label="Event details"
            className="flex min-w-0 flex-col gap-4 rounded-xl border border-border bg-card p-6"
          >
            <div className="flex flex-col gap-1.5">
              <Input
                {...inputProps("title")}
                aria-label="Event Name"
                aria-required
                placeholder="Event Name"
                maxLength={200}
                className="h-auto border-0 bg-transparent px-0 py-0 text-header-lg shadow-none focus-visible:ring-0"
                onChange={(e) => set("title", e.target.value)}
              />
              {fieldErrors.title && (
                <p id="event-title-error" className="text-body-sm text-danger">
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <DateTimeFields
              id="event-starts_at"
              legend="Event Start"
              name="Start"
              required
              value={values.starts_at}
              disabled={pending}
              error={fieldErrors.starts_at}
              onChange={(next) => set("starts_at", next)}
            />
            <DateTimeFields
              id="event-ends_at"
              legend="Event End"
              name="End"
              required
              value={values.ends_at}
              disabled={pending}
              hint="All times are Eastern Time."
              error={fieldErrors.ends_at}
              onChange={(next) => set("ends_at", next)}
            />

            <TextField name="location" label="Location" required error={fieldErrors.location}>
              <Input
                {...inputProps("location")}
                size="lg"
                aria-required
                maxLength={500}
                placeholder="Moscone Centre, ON, 2NL 2B7, Canada"
                onChange={(e) => set("location", e.target.value)}
              />
            </TextField>

            <TextField name="category" label="Category" error={fieldErrors.category}>
              <Input
                {...inputProps("category")}
                size="lg"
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
            </TextField>

            <TextField name="description" label="Event Description" error={fieldErrors.description}>
              <Textarea
                {...inputProps("description")}
                rows={3}
                maxLength={5000}
                placeholder="Event description here..."
                className={TEXTAREA_CLASS}
                onChange={(e) => set("description", e.target.value)}
              />
            </TextField>

            <TextField name="requirements" label="Requirements" error={fieldErrors.requirements}>
              <Textarea
                {...inputProps("requirements")}
                rows={3}
                maxLength={2000}
                placeholder="Have requirements to attend this event?"
                className={TEXTAREA_CLASS}
                onChange={(e) => set("requirements", e.target.value)}
              />
            </TextField>
          </section>
        </div>

        {formError && (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Figma: a full-width bar pinned to the bottom of the page. The negative margins
          cancel the shell's padding so it reaches both edges. */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-background p-4 md:-mx-6 md:-mb-6">
        {event ? (
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        ) : (
          <>
            <Button type="submit" size="lg" variant="outline" disabled={pending}>
              <SaveIcon aria-hidden data-icon="inline-start" />
              Save as Draft
            </Button>
            <Button type="submit" size="lg" value="publish" disabled={pending}>
              Publish Event
            </Button>
          </>
        )}
      </div>

      {dialog === "capacity" && (
        <EventCapacityDialog
          value={values.capacity}
          onClose={() => setDialog(null)}
          onSave={(capacity) => {
            set("capacity", capacity)
            setDialog(null)
          }}
        />
      )}
      {dialog === "registration" && (
        <EventRegistrationDialog
          value={values.registration_deadline}
          startsAt={values.starts_at}
          onClose={() => setDialog(null)}
          onSave={(next) => {
            set("registration_deadline", next)
            setDialog(null)
          }}
        />
      )}
    </form>
  )
}
