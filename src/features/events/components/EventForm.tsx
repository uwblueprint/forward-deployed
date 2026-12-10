"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronRightIcon, RepeatIcon, SaveIcon } from "lucide-react"
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import type { Event } from "@/lib/adapters/types"

import {
  changeEventStatusAction,
  createEventAction,
  publishEventSeriesAction,
  updateEventAction,
} from "../api/actions"
import type { EventQuestion, RegistrationQuestions } from "../api/eventQuestions"
import type { EventResources } from "../api/eventResources"
import type { EventPart } from "../api/manageEvents"
import { REPEAT_LABELS, type SeriesDates } from "../utils/eventSeries"
import { fromZonedInput, toZonedInput } from "../utils/formatEvent"
import { formatEventDateTime } from "../utils/formatStaffEvent"
import { DateTimeFields } from "./DateTimeFields"
import { EventCoverField } from "./EventCoverField"
import { documentErrors, documentsInput, EventDocumentsField, type DocumentDraft } from "./EventDocumentsField"
import { eventSaveErrorMessage, eventStatusErrorMessage } from "./eventErrorMessages"
import { questionInput, type QuestionDraft } from "./EventQuestionsEditor"
import { EventRolesField, roleErrors, rolesInput, type RoleDraft } from "./EventRolesField"
import {
  capacityError,
  EventCapacityDialog,
  EventRegistrationDialog,
  registrationEndError,
} from "./EventSettingsDialogs"
import { EventWaiverField } from "./EventWaiverField"
import { NO_REPEAT, RepeatEnds, repeatDraftError, repeatInput, RepeatSelect, type RepeatDraft } from "./RepeatFields"

export type EventFormProps = {
  /** The event being edited; leave out to create one. */
  event?: Event
  /** The organization's categories, offered as suggestions. */
  categories: string[]
  /** The organization's registration questions, and the event's own when editing (getRegistrationQuestions). */
  questions?: RegistrationQuestions
  /** When editing: the event's roles, documents and series (getEventResources). */
  resources?: EventResources
}

type Values = {
  title: string
  description: string
  category: string
  location: string
  requirements: string
  host_name: string
  additional_directions: string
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
    host_name: event?.host_name ?? "",
    additional_directions: event?.additional_directions ?? "",
    starts_at: event ? toZonedInput(event.starts_at) : "",
    ends_at: event ? toZonedInput(event.ends_at) : "",
    capacity: event?.capacity == null ? "" : String(event.capacity),
    registration_deadline: event?.registration_deadline ? toZonedInput(event.registration_deadline) : "",
  }
}

function questionDraftsOf(questions: EventQuestion[]): QuestionDraft[] {
  return questions.map((question) => ({
    key: question.id,
    id: question.id,
    fieldName: question.fieldName,
    fieldType: question.fieldType,
    required: question.required,
    description: question.description ?? "",
    options: question.options,
  }))
}

function roleDraftsOf(resources?: EventResources): RoleDraft[] {
  return (resources?.roles ?? []).map((role) => ({
    key: role.id,
    id: role.id,
    name: role.name,
    spots: role.spots == null ? "" : String(role.spots),
    filled: role.filled,
  }))
}

function documentDraftsOf(resources?: EventResources): DocumentDraft[] {
  return (resources?.documents ?? []).map((document) => ({
    key: document.id,
    id: document.id,
    title: document.title,
    size: document.fileSize,
    extension: document.extension,
  }))
}

/** Field errors by name: the event's own columns, plus repeat, roles, documents and questions. */
type FieldErrors = Partial<Record<keyof Values | "repeat" | "documents" | "questions" | "roles" | "cover_image_path" | "waiver_path", string>>

/** What the server takes for the event's own fields, or the fields the browser can already tell are wrong. */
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
      host_name: values.host_name,
      additional_directions: values.additional_directions,
      starts_at: startsAt,
      ends_at: endsAt,
      capacity: values.capacity === "" ? null : Number(values.capacity),
      registration_deadline: values.registration_deadline ? fromZonedInput(values.registration_deadline) : null,
    },
  }
}

/** The event's own dates once they are all filled in, for the repeat preview and checks. */
function firstDates(values: Values): SeriesDates | null {
  const startsAt = fromZonedInput(values.starts_at)
  const endsAt = fromZonedInput(values.ends_at)
  if (!startsAt || !endsAt) return null
  return {
    starts_at: startsAt,
    ends_at: endsAt,
    registration_deadline: values.registration_deadline ? fromZonedInput(values.registration_deadline) : null,
  }
}

const PART_NAMES: Record<EventPart, string> = {
  questions: "registration questions",
  roles: "roles",
  documents: "documents",
}

function listOf(parts: EventPart[]): string {
  const names = parts.map((part) => PART_NAMES[part])
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]
}

const TEXTAREA_CLASS = "min-h-22.5 max-h-80 text-body-md wrap-anywhere"

type Intent = "save" | "publish"

/** A new event that saved as a draft but whose publish step was refused. */
type Unpublished = { id: string; seriesId: string | null; reason: string }

/** Publishes a just-saved event, or its whole series. Returns why it couldn't, or null. */
async function publishSaved(saved: { id: string; series_id: string | null }): Promise<string | null> {
  if (saved.series_id) {
    const result = await publishEventSeriesAction(saved.series_id)
    if (!result.ok) return eventSaveErrorMessage(result.error)
    // Only dates still ahead are published; none means they had all started by now.
    return result.data.published > 0 ? null : "An event that has already started can't be published."
  }
  const result = await changeEventStatusAction(saved.id, "published")
  return result.ok ? null : eventStatusErrorMessage(result.error)
}

/** The day of a "YYYY-MM-DDTHH:mm" value, for the calendars' limits. */
const dayOf = (value: string) => value.split("T")[0] || undefined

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
  hint,
  children,
}: {
  name: keyof Values
  label: string
  required?: boolean
  error?: string
  hint?: string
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
      {hint && (
        <p id={`event-${name}-hint`} className="text-caption-sm text-muted-foreground">
          {hint}
        </p>
      )}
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
 * `1284:73644`). Left: the cover image and the settings card (Require
 * Approval, Registration, Event Capacity, Event Waiver). Right: the details,
 * Repeats, Roles and Attach Documents. A new event is saved as a draft, or
 * saved and then published in one go; a repeating one becomes a series with
 * one event per date. If the publish step is refused, the draft stays saved
 * and the form says why and offers to try again. Times are entered on the
 * organization's clock (EVENT_TIME_ZONE), whatever zone the browser is in. Files upload as soon
 * as they are picked; the event points at them once it is saved. The server
 * checks everything again; its field errors show under the fields.
 */
export function EventForm({ event, categories, questions: registrationQuestions, resources }: EventFormProps) {
  const router = useRouter()
  const [values, setValues] = useState(() => valuesOf(event))
  const [requiresApproval, setRequiresApproval] = useState(event?.requires_approval ?? false)
  const [waitlist, setWaitlist] = useState(event?.waitlist_enabled ?? false)
  const [cover, setCover] = useState<string | null>(event?.cover_image_path ?? null)
  const [waiver, setWaiver] = useState<string | null>(event?.waiver_path ?? null)
  const [initialQuestions] = useState(() => questionDraftsOf(registrationQuestions?.event ?? []))
  const [questions, setQuestions] = useState(initialQuestions)
  const [initialRoles] = useState(() => roleDraftsOf(resources))
  const [roles, setRoles] = useState(initialRoles)
  const [initialDocuments] = useState(() => documentDraftsOf(resources))
  const [documents, setDocuments] = useState(initialDocuments)
  const [repeat, setRepeat] = useState<RepeatDraft>(NO_REPEAT)
  const [uploads, setUploads] = useState<Record<string, boolean>>({})
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [rowErrors, setRowErrors] = useState<{ roles: Record<string, string>; documents: Record<string, string> }>({
    roles: {},
    documents: {},
  })
  const [formError, setFormError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<"capacity" | "registration" | null>(null)
  const [unpublished, setUnpublished] = useState<Unpublished | null>(null)
  const [pending, startTransition] = useTransition()
  // Once saved as a draft whose publish failed, the fields show what was saved and can't change here.
  const locked = pending || unpublished !== null
  const noticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (unpublished) noticeRef.current?.focus()
  }, [unpublished])

  const uploading = Object.values(uploads).some(Boolean)
  const trackUpload = (key: string) => (busy: boolean) => setUploads((current) => ({ ...current, [key]: busy }))

  function set(field: keyof Values, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    // The message was about the old value.
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
  }

  function clearError(field: keyof FieldErrors) {
    setFieldErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
  }

  /** The parts that go with the event's own fields; on an edit, only the lists that changed. */
  function extras(): Record<string, unknown> {
    const parts: Record<string, unknown> = {}
    const questionList = questions.map(questionInput)
    const roleList = rolesInput(roles)
    const documentList = documentsInput(documents)
    const changed = (now: unknown, before: unknown) => JSON.stringify(now) !== JSON.stringify(before)
    if (!event || changed(questionList, initialQuestions.map(questionInput))) parts.questions = questionList
    if (!event || changed(roleList, rolesInput(initialRoles))) parts.roles = roleList
    if (!event || changed(documentList, documentsInput(initialDocuments))) parts.documents = documentList
    if (!event) parts.repeat = repeatInput(repeat)
    return parts
  }

  function onSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    if (unpublished) return
    setFormError(null)

    // The button that was pressed: "Publish Event" carries value="publish".
    const submitter = (submitEvent.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const intent: Intent = submitter?.value === "publish" ? "publish" : "save"

    if (uploading) {
      setFormError("Wait for the upload to finish, then save.")
      return
    }

    const prepared = toInput(values)
    const errors: FieldErrors = "errors" in prepared ? { ...prepared.errors } : {}
    const roleProblems = roleErrors(roles)
    const documentProblems = documentErrors(documents)
    const repeatProblem = event ? null : repeatDraftError(repeat, firstDates(values))
    if (repeatProblem) errors.repeat = repeatProblem
    setRowErrors({ roles: roleProblems, documents: documentProblems })
    if (
      "errors" in prepared ||
      repeatProblem ||
      Object.keys(roleProblems).length > 0 ||
      Object.keys(documentProblems).length > 0
    ) {
      setFieldErrors(errors)
      setFormError("Check the highlighted fields.")
      return
    }
    // Checked before saving, so a refused publish doesn't leave a surprise draft behind.
    if (intent === "publish" && new Date(prepared.input.starts_at as string).getTime() <= Date.now()) {
      setFieldErrors({ starts_at: "Choose a start in the future to publish, or save it as a draft" })
      setFormError("Check the highlighted fields.")
      return
    }

    const input = {
      ...prepared.input,
      requires_approval: requiresApproval,
      // A waitlist only means something with a limit.
      waitlist_enabled: values.capacity !== "" && waitlist,
      cover_image_path: cover,
      waiver_path: waiver,
      ...extras(),
    }

    startTransition(async () => {
      const result = event ? await updateEventAction(event.id, input) : await createEventAction(input)
      if (!result.ok) {
        if (result.error.type === "validation") {
          const errors: FieldErrors = {}
          for (const [field, messages] of Object.entries(result.error.fieldErrors)) {
            if (messages?.[0]) errors[field as keyof FieldErrors] = messages[0]
          }
          setFieldErrors(errors)
        }
        setFormError(eventSaveErrorMessage(result.error))
        return
      }
      const saved = result.data
      if (saved.unsavedParts?.length) {
        toast.error(`The event was saved, but its ${listOf(saved.unsavedParts)} weren't.`, {
          description: "Open Edit Event to add them again.",
          timeout: 0,
        })
      }
      if (intent === "publish") {
        const reason = await publishSaved(saved)
        if (reason) {
          // The draft exists now, so the form stays put and locks: saving again would make a second one.
          notPublished({ id: saved.id, seriesId: saved.series_id, reason })
          return
        }
      }
      router.push(`/admin/events/${saved.id}`)
      router.refresh()
    })
  }

  function notPublished(next: Unpublished) {
    setUnpublished(next)
    toast.error("Saved as a draft, but not published", { description: next.reason })
  }

  function retryPublish() {
    if (!unpublished) return
    startTransition(async () => {
      const reason = await publishSaved({ id: unpublished.id, series_id: unpublished.seriesId })
      if (reason) {
        notPublished({ ...unpublished, reason })
        return
      }
      router.push(`/admin/events/${unpublished.id}`)
      router.refresh()
    })
  }

  function inputProps(field: keyof Values, hint?: boolean) {
    const error = fieldErrors[field]
    const describedBy = [error ? `event-${field}-error` : null, hint ? `event-${field}-hint` : null]
      .filter(Boolean)
      .join(" ")
    return {
      id: `event-${field}`,
      name: field,
      value: values[field],
      disabled: locked,
      "aria-invalid": error ? (true as const) : undefined,
      "aria-describedby": describedBy || undefined,
    }
  }

  const deadline = values.registration_deadline ? fromZonedInput(values.registration_deadline) : null
  const capacityValue = values.capacity
    ? `Up to ${values.capacity} volunteers${waitlist ? ", then a waitlist" : ""}`
    : "No limit"
  const registrationValue = [
    deadline ? `Closes ${formatEventDateTime(deadline)}` : "Closes when the event starts",
    questions.length === 1 ? "1 question" : questions.length > 1 ? `${questions.length} questions` : null,
  ]
    .filter(Boolean)
    .join(" · ")
  const series = resources?.series

  return (
    <form onSubmit={onSubmit} className="flex flex-1 flex-col" noValidate>
      <div className="flex flex-col gap-6 pb-6">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,429px)_minmax(0,1fr)] lg:gap-9">
          <div className="flex flex-col gap-6">
            <EventCoverField
              value={cover}
              savedValue={event?.cover_image_path ?? null}
              disabled={locked}
              error={fieldErrors.cover_image_path}
              onUploadingChange={trackUpload("cover")}
              onChange={(path) => {
                setCover(path)
                clearError("cover_image_path")
              }}
            />

            <section
              aria-label="Event settings"
              className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="flex items-center gap-3 px-3 py-2">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span id="event-requires_approval-label" className="text-body-sm text-foreground">
                    Require Approval
                  </span>
                  <span id="event-requires_approval-description" className="text-caption-sm text-muted-foreground">
                    Approval for all volunteers for this event. Sign-ups wait in Pending Review until staff accept them.
                  </span>
                </div>
                <Switch
                  checked={requiresApproval}
                  disabled={locked}
                  aria-labelledby="event-requires_approval-label"
                  aria-describedby="event-requires_approval-description"
                  onCheckedChange={setRequiresApproval}
                />
              </div>
              <SettingsRow
                title="Registration"
                description="Manage questions when they register for the event."
                value={registrationValue}
                error={fieldErrors.registration_deadline ?? fieldErrors.questions}
                errorId="event-registration_deadline-error"
                disabled={locked}
                onOpen={() => setDialog("registration")}
              />
              <SettingsRow
                title="Event Capacity"
                description="Manage how many volunteers can register."
                value={capacityValue}
                error={fieldErrors.capacity}
                errorId="event-capacity-error"
                disabled={locked}
                onOpen={() => setDialog("capacity")}
              />
              <EventWaiverField
                eventId={event?.id}
                value={waiver}
                savedValue={event?.waiver_path ?? null}
                disabled={locked}
                error={fieldErrors.waiver_path}
                onUploadingChange={trackUpload("waiver")}
                onChange={(path) => {
                  setWaiver(path)
                  clearError("waiver_path")
                }}
              />
            </section>
          </div>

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

            <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
              <DateTimeFields
                id="event-starts_at"
                legend="Event Start"
                name="Start"
                required
                value={values.starts_at}
                disabled={locked}
                error={fieldErrors.starts_at}
                onChange={(next) => set("starts_at", next)}
              />
              {event ? (
                event.series_id && (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span className="text-body-sm text-foreground">Repeats</span>
                    <p className="flex h-10 items-center gap-2 text-body-md">
                      <RepeatIcon aria-hidden className="size-4 text-muted-foreground" />
                      Part of a repeating series
                    </p>
                    <p className="max-w-64 text-caption-sm text-muted-foreground">
                      {series
                        ? `${REPEAT_LABELS[series.frequency]}, date ${series.position} of ${series.total}. `
                        : ""}
                      Changes here apply to this date only.
                    </p>
                  </div>
                )
              ) : (
                <RepeatSelect
                  value={repeat}
                  disabled={locked}
                  onChange={(next) => {
                    setRepeat(next)
                    clearError("repeat")
                  }}
                />
              )}
            </div>
            <DateTimeFields
              id="event-ends_at"
              legend="Event End"
              name="End"
              required
              value={values.ends_at}
              minDate={dayOf(values.starts_at)}
              disabled={locked}
              hint="All times are Eastern Time."
              error={fieldErrors.ends_at}
              onChange={(next) => set("ends_at", next)}
            />
            {!event && repeat.frequency !== "none" && (
              <RepeatEnds
                value={repeat}
                first={firstDates(values)}
                minDate={dayOf(values.starts_at)}
                error={fieldErrors.repeat}
                disabled={locked}
                onChange={(next) => {
                  setRepeat(next)
                  clearError("repeat")
                }}
              />
            )}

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

            <TextField name="additional_directions" label="Additional Directions" error={fieldErrors.additional_directions}>
              <Textarea
                {...inputProps("additional_directions")}
                rows={2}
                maxLength={2000}
                placeholder="Which entrance to use, where to park, the code for the door..."
                className={TEXTAREA_CLASS}
                onChange={(e) => set("additional_directions", e.target.value)}
              />
            </TextField>

            <TextField
              name="host_name"
              label="Host"
              error={fieldErrors.host_name}
              hint="Shown as “Hosted by” to volunteers. Leave blank when your organization runs it."
            >
              <Input
                {...inputProps("host_name", true)}
                size="lg"
                maxLength={200}
                placeholder="City of Mississauga"
                onChange={(e) => set("host_name", e.target.value)}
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

            <EventRolesField
              roles={roles}
              errors={rowErrors.roles}
              disabled={locked}
              onChange={(next) => {
                setRoles(next)
                setRowErrors((current) => ({ ...current, roles: {} }))
                clearError("roles")
              }}
            />
            {fieldErrors.roles && <p className="text-body-sm text-danger">{fieldErrors.roles}</p>}

            <EventDocumentsField
              eventId={event?.id}
              documents={documents}
              errors={rowErrors.documents}
              error={fieldErrors.documents}
              disabled={locked}
              onUploadingChange={trackUpload("documents")}
              onChange={(next) => {
                setDocuments(next)
                setRowErrors((current) => ({ ...current, documents: {} }))
                clearError("documents")
              }}
            />
          </section>
        </div>

        {formError && (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        {unpublished && (
          // The button pressed is gone; focus lands here so the reason is in view, just above the next step.
          <Alert ref={noticeRef} tabIndex={-1} variant="warning" className="outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <AlertTitle>Saved as a draft, but not published</AlertTitle>
            <AlertDescription>
              {unpublished.reason} Everything above is saved. Try publishing again, or open the event to change it.
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* Figma: a full-width bar pinned to the bottom of the page. The negative margins
          cancel the shell's padding so it reaches both edges; the negative bottom does the
          same while it sticks, since sticky offsets start inside the scroller's padding. */}
      <div className="sticky -bottom-4 z-10 -mx-4 mt-auto -mb-4 flex flex-wrap items-center justify-end gap-2.5 border-t border-border bg-background p-4 md:-bottom-6 md:-mx-6 md:-mb-6">
        {uploading && (
          <p role="status" className="mr-auto text-body-sm text-muted-foreground">
            Uploading…
          </p>
        )}
        {unpublished ? (
          <>
            <Link
              href={`/admin/events/${unpublished.id}`}
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Open Event
            </Link>
            <Button type="button" size="lg" disabled={pending} onClick={retryPublish}>
              {pending ? "Publishing…" : "Try publishing again"}
            </Button>
          </>
        ) : event ? (
          <Button type="submit" size="lg" disabled={pending || uploading}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        ) : (
          <>
            <Button type="submit" size="lg" variant="outline" disabled={pending || uploading}>
              <SaveIcon aria-hidden data-icon="inline-start" />
              Save as Draft
            </Button>
            <Button type="submit" size="lg" value="publish" disabled={pending || uploading}>
              Publish Event
            </Button>
          </>
        )}
      </div>

      {dialog === "capacity" && (
        <EventCapacityDialog
          value={{ capacity: values.capacity, waitlist }}
          registered={event?.registration_count ?? 0}
          onClose={() => setDialog(null)}
          onSave={(next) => {
            set("capacity", next.capacity)
            setWaitlist(next.waitlist)
            setDialog(null)
          }}
        />
      )}
      {dialog === "registration" && (
        <EventRegistrationDialog
          value={{ deadline: values.registration_deadline, questions }}
          startsAt={values.starts_at}
          organizationQuestions={registrationQuestions?.organization}
          onClose={() => setDialog(null)}
          onSave={(next) => {
            set("registration_deadline", next.deadline)
            setQuestions(next.questions)
            clearError("questions")
            setDialog(null)
          }}
        />
      )}
    </form>
  )
}
