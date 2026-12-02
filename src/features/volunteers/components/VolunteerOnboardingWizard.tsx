"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import { CustomFieldQuestions, toCustomFieldAnswers } from "@/components/common/custom-fields"
import type { QuestionValues } from "@/components/common/custom-fields"
import { clearDraft, useMultiStepWizard } from "@/components/common/forms"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { CustomField } from "@/lib/customFieldAnswers"
import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"
import type { Json } from "@/lib/supabase/database.types"

import { deleteDraftAction, saveDraftAction, submitVolunteerApplicationAction, submitVolunteerOnboardingAction } from "../api/actions"
import {
  availabilitySchema,
  consentSchema,
  personalDetailsSchema,
  resumeSchema,
  type Availability,
  type Consent,
  type PersonalDetails,
} from "../schemas/volunteerSchema"
import { ResumeUpload } from "./ResumeUpload"

/** Draft storage key. Fixed per-form, not per-user - no auth-scoped formId needed here. */
const FORM_ID = "volunteer-onboarding"

/**
 * The server-backed application draft (src/features/volunteers/api/applicationDrafts.ts)
 * stores one `responses` JSON blob. The in-progress resume path is kept in
 * the same blob under this key, since it's otherwise just another piece of
 * not-yet-submitted application state - `toCustomFieldAnswers`/
 * `validateCustomFieldAnswers` only ever read keys that match a real
 * `custom_fields.id` (a uuid), so this fixed, non-uuid key is always ignored
 * by both, and never reaches `submitVolunteerApplication`'s payload.
 */
const RESUME_DRAFT_KEY = "__resumePath"

export interface VolunteerOnboardingDraft {
  responses: QuestionValues
  resumePath: string | null
}

/** Unpacks a loaded application_drafts row into question answers and the in-progress resume path. */
export function splitOnboardingDraft(responses: Record<string, Json>): VolunteerOnboardingDraft {
  const { [RESUME_DRAFT_KEY]: resume, ...answers } = responses
  return {
    responses: answers as QuestionValues,
    resumePath: typeof resume === "string" ? resume : null,
  }
}

const INITIAL_STEP_VALUES: unknown[] = [
  { phone: "", location: "" },
  { availability: [] },
  { resumePath: "" },
  { agreedToTerms: false },
]

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}

function errorId(name: string): string {
  return `${name}-error`
}

const STEP_LABELS = ["Basic Info", "Availability", "Questions", "Review"]

function Stepper({ currentStepIndex }: { currentStepIndex: number }) {
  return (
    <ol className="flex flex-wrap gap-4 border-b border-border pb-4 text-sm">
      {STEP_LABELS.map((label, index) => (
        <li
          key={label}
          className={
            index === currentStepIndex
              ? "font-medium text-foreground"
              : index < currentStepIndex
                ? "text-muted-foreground"
                : "text-muted-foreground/60"
          }
        >
          {index + 1}. {label}
        </li>
      ))}
    </ol>
  )
}

export interface VolunteerOnboardingWizardProps {
  displayFirstName?: string
  displayLastName?: string
  displayEmail?: string
  /** Already created in an earlier visit, or null for a brand-new applicant. */
  initialVolunteerId?: string | null
  /** The caller's organization's application questions. */
  questions?: CustomField[]
  /** A previously saved in-progress draft of the Questions step, if any. */
  initialDraft?: VolunteerOnboardingDraft | null
}

/**
 * The FOR-105 onboarding wizard: Basic Info, Availability, Questions,
 * Review. Creating the volunteer profile (Basic Info + Availability) and
 * submitting the application (Questions + Review) are two separate backend
 * calls - the resume uploaded on the Questions step needs an actual
 * volunteer_id to write under (see the `resumes` bucket's storage
 * policies), so the profile is created as soon as Availability validates,
 * before Questions ever renders.
 *
 * After a successful submission this calls `router.refresh()` rather than
 * rendering its own "submitted" state - the server page re-reads
 * `getApplicationStatus()` and renders the status screen instead, the same
 * one a returning visitor with an existing application sees.
 */
export function VolunteerOnboardingWizard({
  displayFirstName = "",
  displayLastName = "",
  displayEmail = "",
  initialVolunteerId = null,
  questions = [],
  initialDraft = null,
}: VolunteerOnboardingWizardProps = {}) {
  const router = useRouter()
  const wizard = useMultiStepWizard({
    totalSteps: 4,
    initialStep: initialVolunteerId ? 2 : 0,
    formId: FORM_ID,
    stepSchemas: [personalDetailsSchema, availabilitySchema, resumeSchema, consentSchema],
    initialValues: INITIAL_STEP_VALUES,
  })

  const [volunteerId, setVolunteerId] = useState(initialVolunteerId)
  const [questionValues, setQuestionValues] = useState<QuestionValues>(initialDraft?.responses ?? {})
  const [questionErrors, setQuestionErrors] = useState<Record<string, string[]>>({})
  const [resumePath, setResumePath] = useState<string | null>(initialDraft?.resumePath ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const personalDetails = (wizard.values[0] ?? {}) as Partial<PersonalDetails>
  const availability = (wizard.values[1] ?? {}) as Partial<Availability>
  const consent = (wizard.values[3] ?? {}) as Partial<Consent>

  function fieldError(name: string): string | undefined {
    return wizard.errors?.[name]
  }

  function describedBy(name: string): string | undefined {
    return fieldError(name) ? errorId(name) : undefined
  }

  function updatePersonalDetails(patch: Partial<PersonalDetails>) {
    wizard.setStepValue(0, { ...personalDetails, ...patch })
  }

  function updateResumePath(path: string | null) {
    setResumePath(path)
    wizard.setStepValue(2, { resumePath: path ?? "" })
  }

  async function handleBasicInfoNext() {
    wizard.next()
  }

  /** Creates the volunteer profile (if it doesn't already exist) before moving on to Questions. */
  async function handleAvailabilityNext() {
    if (volunteerId) {
      wizard.next()
      return
    }

    const parsed = availabilitySchema.safeParse(availability)
    if (!parsed.success) {
      wizard.next()
      return
    }

    setSubmitError(null)
    setSubmitting(true)
    try {
      const result = await submitVolunteerOnboardingAction({ ...personalDetails, ...parsed.data })
      if (!result.ok) {
        setSubmitError(
          result.error.type === "unauthenticated"
            ? "Your session has expired. Sign in again to finish onboarding."
            : "Something went wrong saving your details. Please try again."
        )
        return
      }
      setVolunteerId(result.data.id)
      wizard.next()
    } finally {
      setSubmitting(false)
    }
  }

  /** Validates the organization's custom questions (dynamic, not a static schema) alongside the fixed resume field. */
  function handleQuestionsNext() {
    const answers = toCustomFieldAnswers(questions, questionValues)
    const validated = validateCustomFieldAnswers(questions, answers)
    setQuestionErrors(validated.ok ? {} : validated.fieldErrors)

    // Always runs, so a missing resume and a missing answer both show up
    // together rather than one hiding behind the other.
    const result = wizard.next()
    if (!validated.ok || !result.success) return

    void saveDraftAction({ ...answers, [RESUME_DRAFT_KEY]: resumePath ?? "" })
  }

  async function handleSubmit() {
    const result = wizard.next()
    if (!result.success) return

    const answers = toCustomFieldAnswers(questions, questionValues)
    const genericError = "Something went wrong submitting your application. Please try again."

    setSubmitError(null)
    setSubmitting(true)
    try {
      const submission = await submitVolunteerApplicationAction(answers, resumePath ?? undefined)
      if (!submission.ok) {
        setSubmitError(
          submission.error.type === "unauthenticated"
            ? "Your session has expired. Sign in again to submit."
            : submission.error.type === "duplicate"
              ? "You already have an application being reviewed."
              : submission.error.type === "not-eligible"
                ? "You're not eligible to apply right now."
                : genericError
        )
        return
      }

      clearDraft(FORM_ID)
      await deleteDraftAction()
      router.refresh()
    } catch {
      setSubmitError(genericError)
    } finally {
      setSubmitting(false)
    }
  }

  function handleContinue() {
    if (wizard.currentStepIndex === 0) void handleBasicInfoNext()
    else if (wizard.currentStepIndex === 1) void handleAvailabilityNext()
    else if (wizard.currentStepIndex === 2) handleQuestionsNext()
    else void handleSubmit()
  }

  const continueLabel = submitting
    ? wizard.isLastStep
      ? "Submitting…"
      : "Saving…"
    : wizard.isLastStep
      ? "Submit"
      : "Continue"

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        handleContinue()
      }}
      className="flex max-w-2xl flex-col gap-6"
    >
      <Stepper currentStepIndex={wizard.currentStepIndex} />

      {wizard.currentStepIndex === 0 && (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-semibold">Basic Info</h2>
            <p className="text-sm text-muted-foreground">Tell us a bit about yourself and how you&apos;d like to help.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="firstName">First name</Label>
              <Input id="firstName" value={displayFirstName} readOnly aria-readonly="true" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lastName">Last name</Label>
              <Input id="lastName" value={displayLastName} readOnly aria-readonly="true" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={displayEmail} readOnly aria-readonly="true" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone">Phone number</Label>
              <Input
                id="phone"
                type="tel"
                value={personalDetails.phone ?? ""}
                onChange={(event) => updatePersonalDetails({ phone: event.target.value })}
                aria-invalid={Boolean(fieldError("phone"))}
                aria-describedby={describedBy("phone")}
              />
              <FieldError id={errorId("phone")} message={fieldError("phone")} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="location">Location</Label>
            <Input
              id="location"
              value={personalDetails.location ?? ""}
              onChange={(event) => updatePersonalDetails({ location: event.target.value })}
              aria-invalid={Boolean(fieldError("location"))}
              aria-describedby={describedBy("location")}
            />
            <FieldError id={errorId("location")} message={fieldError("location")} />
          </div>
        </div>
      )}

      {wizard.currentStepIndex === 1 && (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-semibold">Availability</h2>
            <p className="text-sm text-muted-foreground">Let us know when you&apos;re available to help.</p>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">
              Weekly availability
              <span aria-hidden className="text-destructive">
                *
              </span>
            </legend>
            <p className="text-sm text-muted-foreground">Select the slots where you are free on a weekly basis.</p>
            <AvailabilityGrid
              value={availability.availability ?? []}
              onChange={(value) => wizard.setStepValue(1, { availability: value })}
              aria-describedby={describedBy("availability")}
            />
            <FieldError id={errorId("availability")} message={fieldError("availability")} />
          </fieldset>

          {submitError && (
            <p role="alert" className="text-sm text-destructive">
              {submitError}
            </p>
          )}
        </div>
      )}

      {wizard.currentStepIndex === 2 && volunteerId && (
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-xl font-semibold">Questions</h2>
            <p className="text-sm text-muted-foreground">Answer a few questions so we can get to know you.</p>
          </div>

          <CustomFieldQuestions
            questions={questions}
            values={questionValues}
            errors={questionErrors}
            disabled={submitting}
            onChange={(id, value) => setQuestionValues((current) => ({ ...current, [id]: value }))}
          />

          <ResumeUpload
            volunteerId={volunteerId}
            value={resumePath}
            onChange={updateResumePath}
            disabled={submitting}
            error={fieldError("resumePath")}
          />
        </div>
      )}

      {wizard.currentStepIndex === 3 && (
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-xl font-semibold">Review</h2>
            <p className="text-sm text-muted-foreground">Make sure everything looks right before you submit.</p>
          </div>

          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Basic Info</h3>
                <Button type="button" variant="ghost" size="sm" onClick={() => wizard.goToStep(0)}>
                  Edit
                </Button>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">First name</dt>
                  <dd>{displayFirstName || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Last name</dt>
                  <dd>{displayLastName || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd>{displayEmail || "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Phone</dt>
                  <dd>{personalDetails.phone || "—"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Location</dt>
                  <dd>{personalDetails.location || "—"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Availability</h3>
                <Button type="button" variant="ghost" size="sm" onClick={() => wizard.goToStep(1)}>
                  Edit
                </Button>
              </div>
              <AvailabilityGrid value={availability.availability ?? []} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Questions</h3>
                <Button type="button" variant="ghost" size="sm" onClick={() => wizard.goToStep(2)}>
                  Edit
                </Button>
              </div>
              <dl className="flex flex-col gap-2 text-sm">
                {questions.map((question) => {
                  const value = questionValues[question.id]
                  const display = Array.isArray(value) ? value.join(", ") : value === true ? "Yes" : value === false ? "No" : (value ?? "—")
                  return (
                    <div key={question.id}>
                      <dt className="text-xs text-muted-foreground">{question.field_name}</dt>
                      <dd>{display || "—"}</dd>
                    </div>
                  )
                })}
                <div>
                  <dt className="text-xs text-muted-foreground">Resume</dt>
                  <dd>{resumePath ? "Attached" : "—"}</dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Confirm your answers</legend>
            <p className="text-sm text-muted-foreground">
              To prevent misidentification, please check that your responses are accurate.
            </p>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={consent.agreedToTerms === true}
                onCheckedChange={(checked) => wizard.setStepValue(3, { agreedToTerms: checked === true })}
                aria-invalid={Boolean(fieldError("agreedToTerms"))}
                aria-describedby={describedBy("agreedToTerms")}
              />
              I confirm that my answers were honest and true.
            </label>
            <FieldError id={errorId("agreedToTerms")} message={fieldError("agreedToTerms")} />
          </fieldset>

          {submitError && (
            <p role="alert" className="text-sm text-destructive">
              {submitError}
            </p>
          )}
        </div>
      )}

      <div className="flex justify-between gap-2">
        <Button type="button" variant="outline" onClick={wizard.prev} disabled={wizard.isFirstStep || submitting}>
          Back
        </Button>
        <Button type="submit" disabled={submitting}>
          {continueLabel}
        </Button>
      </div>
    </form>
  )
}
