"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

import type { EventQuestion } from "../api/eventQuestions"
import { capacityBelowRegisteredError } from "../schemas/eventSchema"
import { fromZonedInput } from "../utils/formatEvent"
import { DateTimeFields } from "./DateTimeFields"
import {
  EventQuestionsEditor,
  QUESTION_TYPE_LABELS,
  questionErrors,
  type QuestionDraft,
  type QuestionErrors,
} from "./EventQuestionsEditor"

type DialogProps<T> = {
  /** The form's current value; the dialog edits a copy until Save changes. */
  value: T
  onSave: (value: T) => void
  onClose: () => void
}

/** Whole numbers only: Number("1.5") and Number("1e3") would both pass a looser check. */
export function capacityError(text: string): string | null {
  return /^\d+$/.test(text.trim()) && Number(text) >= 1 ? null : "Enter a whole number of at least 1"
}

/** The Event Capacity dialog's values: "" capacity means no limit. */
export type CapacityValue = { capacity: string; waitlist: boolean }

/**
 * Figma "Event Capacity" (`1284:71865`): "Limit Event Capacity" turns the
 * number on; off means anyone can sign up. "Over Capacity Waitlist" sends
 * sign-ups past the limit to Pending Review instead of refusing them; it
 * only means something with a limit, so it is off and disabled without one.
 * On an edit, a new limit below the volunteers already registered is
 * refused (updateEvent refuses it too).
 */
export function EventCapacityDialog({
  value,
  onSave,
  onClose,
  registered = 0,
}: DialogProps<CapacityValue> & {
  /** Volunteers registered for the event being edited. */
  registered?: number
}) {
  const id = useId()
  const [limited, setLimited] = useState(value.capacity !== "")
  const [capacity, setCapacity] = useState(value.capacity)
  const [waitlist, setWaitlist] = useState(value.waitlist)
  const [error, setError] = useState<string | null>(null)

  function save() {
    if (!limited) return onSave({ capacity: "", waitlist: false })
    const problem =
      capacityError(capacity) ??
      capacityBelowRegisteredError(Number(capacity), {
        capacity: value.capacity === "" ? null : Number(value.capacity),
        registration_count: registered,
      })
    if (problem) return setError(problem)
    onSave({ capacity: capacity.trim(), waitlist })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-139">
        <ModalHeader>
          <ModalTitle>Event Capacity</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-4">
          <Label className="justify-between font-medium">
            Limit Event Capacity
            <Switch
              checked={limited}
              onCheckedChange={(checked) => {
                setLimited(checked)
                setError(null)
              }}
            />
          </Label>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor={`${id}-capacity`} className="font-medium">
                Event Capacity
              </Label>
              <Input
                id={`${id}-capacity`}
                inputMode="numeric"
                className="w-28"
                value={capacity}
                disabled={!limited}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-capacity-error` : undefined}
                onChange={(event) => {
                  setCapacity(event.target.value)
                  setError(null)
                }}
              />
            </div>
            {error && (
              <p id={`${id}-capacity-error`} className="text-right text-body-sm text-danger">
                {error}
              </p>
            )}
          </div>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col">
              <Label id={`${id}-waitlist-label`} htmlFor={`${id}-waitlist`} className="font-medium">
                Over Capacity Waitlist
              </Label>
              <p id={`${id}-waitlist-description`} className="text-caption-sm text-muted-foreground">
                Waitlist opens when the capacity is reached. Only approved volunteers count towards it.
                {!limited && " Limit the capacity to use it."}
              </p>
            </div>
            <Switch
              id={`${id}-waitlist`}
              checked={limited && waitlist}
              disabled={!limited}
              aria-labelledby={`${id}-waitlist-label`}
              aria-describedby={`${id}-waitlist-description`}
              onCheckedChange={setWaitlist}
            />
          </div>
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Discard Changes</DialogClose>
          <Button type="button" onClick={save}>
            Save changes
          </Button>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}

/** Why a registration end can't be saved, or null. Blank is fine: sign-ups then close at the start. */
export function registrationEndError(value: string, startsAt: string): string | null {
  if (value === "") return null
  const deadline = fromZonedInput(value)
  if (!deadline) return "Enter both a date and a time, or leave both blank"
  const start = fromZonedInput(startsAt)
  if (start && Date.parse(deadline) > Date.parse(start)) return "Registration can't close after the event starts"
  return null
}

/** The Registration dialog's values. */
export type RegistrationValue = {
  /** "YYYY-MM-DDTHH:mm" on the organization's clock, or "" to close at the start. */
  deadline: string
  /** This event's own questions, in order. */
  questions: QuestionDraft[]
}

/**
 * Figma "Registration" (`1284:72069`): name and email are collected
 * automatically; "Custom questions" are this event's own. The designers
 * moved Registration End here from the main form ("put in registration").
 * The organization's questions (set in Settings) are asked first at every
 * event, so they are listed read-only above this event's.
 */
export function EventRegistrationDialog({
  value,
  startsAt,
  organizationQuestions = [],
  onSave,
  onClose,
}: DialogProps<RegistrationValue> & {
  /** The form's start, so the end can't be set after it. */
  startsAt: string
  organizationQuestions?: EventQuestion[]
}) {
  const id = useId()
  const [deadline, setDeadline] = useState(value.deadline)
  const [questions, setQuestions] = useState(value.questions)
  const [deadlineError, setDeadlineError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, QuestionErrors>>({})

  function save() {
    const deadlineProblem = registrationEndError(deadline, startsAt)
    const problems = questionErrors(questions)
    setDeadlineError(deadlineProblem)
    setErrors(problems)
    if (deadlineProblem || Object.keys(problems).length > 0) return
    onSave({ deadline, questions })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Registration</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-6">
          <p className="text-caption-sm text-muted-foreground">
            Name and email are collected automatically and cannot be removed.
          </p>
          <DateTimeFields
            id="event-registration_deadline"
            legend="Registration End"
            name="Registration end"
            value={deadline}
            maxDate={startsAt.split("T")[0] || undefined}
            hint="Leave blank to close sign-ups when the event starts. All times are Eastern Time."
            error={deadlineError ?? undefined}
            onChange={(next) => {
              setDeadline(next)
              setDeadlineError(null)
            }}
          />

          {organizationQuestions.length > 0 && (
            <section aria-labelledby={`${id}-organization`} className="flex flex-col gap-2">
              <h3 id={`${id}-organization`} className="text-body-sm font-medium text-foreground">
                Asked at every event
              </h3>
              <p className="text-caption-sm text-muted-foreground">
                Your organization&apos;s questions come first. An admin changes them in Settings.
              </p>
              <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background">
                {organizationQuestions.map((question) => (
                  <li key={question.id} className="flex flex-col px-4 py-2">
                    <span className="text-body-sm wrap-anywhere">{question.fieldName}</span>
                    <span className="text-caption-sm text-muted-foreground">
                      {QUESTION_TYPE_LABELS[question.fieldType]} · {question.required ? "Required" : "Optional"}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section aria-labelledby={`${id}-custom`} className="flex flex-col gap-2">
            <h3 id={`${id}-custom`} className="text-body-sm font-medium text-foreground">
              Custom questions
            </h3>
            <EventQuestionsEditor
              questions={questions}
              errors={errors}
              onChange={(next) => {
                setQuestions(next)
                setErrors({})
              }}
            />
          </section>
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button type="button" onClick={save}>
            Save changes
          </Button>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}
