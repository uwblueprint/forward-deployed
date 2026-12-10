"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, FileIcon, Pencil } from "lucide-react"
import { cn } from "@/lib/utils"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import { CustomFieldQuestions, toCustomFieldAnswers } from "@/components/common/custom-fields"
import type { QuestionValues } from "@/components/common/custom-fields"
import { clearDraft, useMultiStepWizard } from "@/components/common/forms"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { CustomField } from "@/lib/customFieldAnswers"
import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"

import {
  deleteDraftAction,
  saveDraftAction,
  submitVolunteerApplicationAction,
  submitVolunteerOnboardingAction,
  updateMyOnboardingDetailsAction,
} from "../api/actions"
import {
  availabilitySchema,
  consentSchema,
  personalDetailsSchema,
  resumeSchema,
  type Availability,
  type Consent,
  type PersonalDetails,
} from "../schemas/volunteerSchema"
import {
  RESUME_DRAFT_KEY,
  RESUME_NAME_DRAFT_KEY,
  RESUME_SIZE_DRAFT_KEY,
  formatFileSize,
  type ResumeFileInfo,
  type VolunteerOnboardingDraft,
} from "../utils/onboardingDraft"
import { ResumeUpload } from "./ResumeUpload"

/**
 * Draft storage key, one per account: the draft holds a phone number and a
 * location, and a shared computer must not show it to whoever signs in next.
 */
function draftFormId(userId: string | null): string {
  return `volunteer-onboarding:${userId ?? "signed-out"}`
}

/** The key every account used to share. Anything still under it is dropped. */
const LEGACY_FORM_ID = "volunteer-onboarding"

const INITIAL_STEP_VALUES: unknown[] = [
  { phone: "", location: "" },
  { availability: [] },
  { resumePath: "" },
  { agreedToTerms: false },
]

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="text-body-sm text-danger">
      {message}
    </p>
  )
}

function errorId(name: string): string {
  return `${name}-error`
}

/**
 * Shared field-sizing override. The shared Input component defaults to a
 * dense `h-8`/14px-on-desktop size (`md:text-body-sm`) meant for tighter admin
 * tables elsewhere in the app - the frozen design's fields are taller
 * (40px) with 16px text at every width, so this cancels that downshift
 * rather than changing the shared component's default for every caller.
 */
const FIELD_CLASS = "h-10 rounded-lg border-border-default px-3 py-2 text-base md:text-base"

/** Matches the frozen design's 40px-tall Back/Continue buttons (the shared Button defaults to a denser 32px). */
const NAV_BUTTON_CLASS = "h-10 rounded-md px-4"

/** Required-field marker, matching the frozen design's text/danger color. */
function Required() {
  return (
    <span aria-hidden className="text-danger">
      *
    </span>
  )
}

/** The Review step's "Confirm your answers" banner icon - the exact shield path data exported from Figma's "Alert" component (node 1193:1504), not a substituted lucide icon. */
function WarningIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden className={className}>
      <path
        d="M8 14.6667C8 14.6667 13.3333 12 13.3333 8V3.33333L8 1.33333L2.66667 3.33333V8C2.66667 12 8 14.6667 8 14.6667Z"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke="currentColor"
      />
      <path d="M8 5.33333V8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" />
      <path d="M8 10.6667H8.00667" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor" />
    </svg>
  )
}

/**
 * The Review step's summary cards: a bordered box with no fill of its own
 * (the frozen design lets the canvas gray show through) and an icon-only
 * edit button in the corner, rather than a text "Edit" link.
 */
function SummaryCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-4 rounded-lg border border-border-default p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-header-sm">{title}</h3>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onEdit}
          aria-label={`Edit ${title}`}
          className="h-8 w-8 rounded-lg border-border-default bg-background"
        >
          <Pencil className="size-4" />
        </Button>
      </div>
      {children}
    </div>
  )
}

function SummaryField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="text-base text-foreground">{value || "—"}</dd>
    </div>
  )
}

// The stored file has a generated name, so without the original one (an older
// draft) this says "Resume" instead of showing that.
function ResumeAttachmentChip({ file }: { file: ResumeFileInfo | null }) {
  return (
    <div className="flex w-fit items-center gap-2.5 rounded-md border border-border-default bg-background p-1.5">
      <div className="flex size-8 items-center justify-center rounded-lg bg-[#eeedec]">
        <FileIcon className="size-4 text-foreground" />
      </div>
      <div className="flex flex-col text-xs leading-4">
        <span className="font-medium text-foreground">{file?.name ?? "Resume"}</span>
        <span className="text-muted-foreground">PDF{file ? ` · ${formatFileSize(file.size)}` : ""}</span>
      </div>
    </div>
  )
}

const STEP_LABELS = ["Basic Info", "Availability", "Questions", "Review"]

/** The frozen design's step bar: a full-bleed row, equal-width columns, solid-filled circles for the current/completed step and a light gray circle for steps still ahead. */
function Stepper({ currentStepIndex }: { currentStepIndex: number }) {
  return (
    <ol className="flex h-16 shrink-0 border-b border-border-default bg-[#eeedec]">
      {STEP_LABELS.map((label, index) => {
        const done = index <= currentStepIndex
        return (
          <li key={label} className="flex flex-1 items-center justify-center gap-2">
            <span
              className={cn(
                "flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] leading-none font-medium",
                done ? "bg-primary text-primary-foreground" : "bg-border text-muted-foreground"
              )}
            >
              {index < currentStepIndex ? <CheckIcon className="size-2.5" /> : index + 1}
            </span>
            <span className={cn("text-body-sm", done ? "font-medium text-foreground" : "text-muted-foreground")}>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export interface VolunteerOnboardingWizardProps {
  displayFirstName?: string
  displayLastName?: string
  displayEmail?: string
  /** The signed-in account, which the browser draft is kept under. */
  userId?: string | null
  /** Already created in an earlier visit, or null for a brand-new applicant. */
  initialVolunteerId?: string | null
  /** What the existing profile already says, so nobody retypes it. */
  initialProfile?: (Partial<PersonalDetails> & Partial<Availability>) | null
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
  userId = null,
  initialVolunteerId = null,
  initialProfile = null,
  questions = [],
  initialDraft = null,
}: VolunteerOnboardingWizardProps = {}) {
  const router = useRouter()
  const formId = draftFormId(userId)
  const wizard = useMultiStepWizard({
    totalSteps: 4,
    initialStep: initialVolunteerId ? 2 : 0,
    formId,
    stepSchemas: [personalDetailsSchema, availabilitySchema, resumeSchema, consentSchema],
    // Seeds the resume step from a server-loaded draft (resuming on a
    // fresh browser/session, so there's no localStorage draft to restore
    // from) - otherwise the wizard's own step value stays empty even
    // though `resumePath` state and the visible chip already show it.
    initialValues: [
      initialProfile ? { phone: initialProfile.phone ?? "", location: initialProfile.location ?? "" } : INITIAL_STEP_VALUES[0],
      initialProfile ? { availability: initialProfile.availability ?? [] } : INITIAL_STEP_VALUES[1],
      initialDraft?.resumePath ? { resumePath: initialDraft.resumePath } : INITIAL_STEP_VALUES[2],
      INITIAL_STEP_VALUES[3],
    ],
  })

  const [volunteerId, setVolunteerId] = useState(initialVolunteerId)
  const [questionValues, setQuestionValues] = useState<QuestionValues>(initialDraft?.responses ?? {})
  const [questionErrors, setQuestionErrors] = useState<Record<string, string[]>>({})
  const [resumePath, setResumePath] = useState<string | null>(initialDraft?.resumePath ?? null)
  const [resumeFile, setResumeFile] = useState<ResumeFileInfo | null>(initialDraft?.resumeFile ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    clearDraft(LEGACY_FORM_ID)
  }, [])

  const scrollRef = useRef<HTMLDivElement>(null)
  const [showTopFade, setShowTopFade] = useState(false)
  const [showBottomFade, setShowBottomFade] = useState(false)

  function updateScrollFades() {
    const el = scrollRef.current
    if (!el) return
    setShowTopFade(el.scrollTop > 0)
    setShowBottomFade(el.scrollTop + el.clientHeight < el.scrollHeight - 1)
  }

  // Content height changes with every step (and with validation errors within a step), so
  // re-measure whenever either changes instead of only once on mount.
  useEffect(() => {
    updateScrollFades()
  }, [wizard.currentStepIndex, wizard.errors])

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

  function updateResumePath(path: string | null, file: ResumeFileInfo | null) {
    setResumePath(path)
    setResumeFile(file)
    wizard.setStepValue(2, { resumePath: path ?? "" })
  }

  async function handleBasicInfoNext() {
    wizard.next()
  }

  /** Creates the volunteer profile, or saves the changes to an existing one, before moving on to Questions. */
  async function handleAvailabilityNext() {
    const parsed = availabilitySchema.safeParse(availability)
    if (!parsed.success) {
      wizard.next()
      return
    }

    setSubmitError(null)
    setSubmitting(true)
    try {
      const details = { ...personalDetails, ...parsed.data }
      const result = volunteerId
        ? await updateMyOnboardingDetailsAction(details)
        : await submitVolunteerOnboardingAction(details)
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

    void saveDraftAction({
      ...answers,
      [RESUME_DRAFT_KEY]: resumePath ?? "",
      ...(resumePath && resumeFile
        ? { [RESUME_NAME_DRAFT_KEY]: resumeFile.name, [RESUME_SIZE_DRAFT_KEY]: resumeFile.size }
        : {}),
    })
  }

  async function handleSubmit() {
    const result = wizard.next()
    if (!result.success) return

    const answers = toCustomFieldAnswers(questions, questionValues)
    const genericError = "Something went wrong submitting your application. Please try again."

    setSubmitError(null)
    setSubmitting(true)
    try {
      const submission = await submitVolunteerApplicationAction(
        answers,
        resumePath ?? undefined,
        consent.agreedToTerms === true
      )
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

      clearDraft(formId)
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
      className="flex h-full min-h-0 flex-1 flex-col"
    >
      <Stepper currentStepIndex={wizard.currentStepIndex} />

      <div className="flex min-h-0 flex-1 flex-col bg-muted p-6 sm:p-14">
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            onScroll={updateScrollFades}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="m-auto flex w-full max-w-[502px] flex-col gap-8">
            {wizard.currentStepIndex === 0 && (
              <>
                <div className="flex flex-col gap-2">
                  <h2 className="text-header-lg">Basic Info</h2>
                  <p className="text-body-lg text-muted-foreground">
                    Tell us a bit about yourself and how you&apos;d like to help.
                  </p>
                </div>
                <hr className="border-border-default" />
                <div className="flex flex-col gap-6">
                  <div className="grid gap-6 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="firstName" className="gap-0.5 font-normal">First name</Label>
                      <Input id="firstName" className={FIELD_CLASS} value={displayFirstName} readOnly aria-readonly="true" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="lastName" className="gap-0.5 font-normal">Last name</Label>
                      <Input id="lastName" className={FIELD_CLASS} value={displayLastName} readOnly aria-readonly="true" />
                    </div>
                  </div>
                  <div className="grid gap-6 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="email" className="gap-0.5 font-normal">
                        Email
                        <Required />
                      </Label>
                      <Input id="email" className={FIELD_CLASS} value={displayEmail} readOnly aria-readonly="true" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="phone" className="gap-0.5 font-normal">
                        Phone number
                        <Required />
                      </Label>
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="123-456-789"
                        className={FIELD_CLASS}
                        value={personalDetails.phone ?? ""}
                        onChange={(event) => updatePersonalDetails({ phone: event.target.value })}
                        aria-invalid={Boolean(fieldError("phone"))}
                        aria-describedby={describedBy("phone")}
                      />
                      <FieldError id={errorId("phone")} message={fieldError("phone")} />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="location" className="gap-0.5 font-normal">
                      Location
                      <Required />
                    </Label>
                    <Input
                      id="location"
                      placeholder="Enter a city"
                      className={FIELD_CLASS}
                      value={personalDetails.location ?? ""}
                      onChange={(event) => updatePersonalDetails({ location: event.target.value })}
                      aria-invalid={Boolean(fieldError("location"))}
                      aria-describedby={describedBy("location")}
                    />
                    <FieldError id={errorId("location")} message={fieldError("location")} />
                  </div>
                </div>
              </>
            )}

            {wizard.currentStepIndex === 1 && (
              <>
                <div className="flex flex-col gap-2">
                  <h2 className="text-header-lg">Availability</h2>
                  <p className="text-body-lg text-muted-foreground">Let us know when you&apos;re available to help.</p>
                </div>
                <hr className="border-border-default" />
                <fieldset className="flex flex-col gap-2">
                  <legend className="inline-flex items-center gap-0.5 text-body-sm">
                    Weekly availability
                    <Required />
                  </legend>
                  <p className="text-body-sm text-muted-foreground">Select the slots where you are free on a weekly basis.</p>
                  <AvailabilityGrid
                    value={availability.availability ?? []}
                    onChange={(value) => wizard.setStepValue(1, { availability: value })}
                    aria-describedby={describedBy("availability")}
                    legend
                  />
                  <FieldError id={errorId("availability")} message={fieldError("availability")} />
                </fieldset>

                {submitError && (
                  <p role="alert" className="text-body-sm text-danger">
                    {submitError}
                  </p>
                )}
              </>
            )}

            {wizard.currentStepIndex === 2 && volunteerId && (
              <>
                <div className="flex flex-col gap-2">
                  <h2 className="text-header-lg">Questions</h2>
                  <p className="text-body-lg text-muted-foreground">Answer a few questions so we can get to know you.</p>
                </div>
                <hr className="border-border-default" />
                <div className="flex flex-col gap-6">
                  <CustomFieldQuestions
                    questions={questions}
                    values={questionValues}
                    errors={questionErrors}
                    disabled={submitting}
                    onChange={(id, value) => {
                      setQuestionValues((current) => ({ ...current, [id]: value }))
                      // The message was about the old answer.
                      setQuestionErrors((current) => {
                        if (!current[id]) return current
                        const rest = { ...current }
                        delete rest[id]
                        return rest
                      })
                    }}
                  />

                  <ResumeUpload
                    volunteerId={volunteerId}
                    value={resumePath}
                    file={resumeFile}
                    onChange={updateResumePath}
                    disabled={submitting}
                    error={fieldError("resumePath")}
                  />
                </div>
              </>
            )}

            {wizard.currentStepIndex === 3 && (
              <>
                <div className="flex flex-col gap-2">
                  <h2 className="text-header-lg">Review</h2>
                  <p className="text-body-lg text-muted-foreground">Make sure everything looks right before you submit.</p>
                </div>
                <hr className="border-border-default" />
                <div className="flex flex-col gap-4">
                  <SummaryCard title="Basic Info" onEdit={() => wizard.goToStep(0)}>
                    <div className="flex gap-8">
                      <dl className="flex flex-1 flex-col gap-4">
                        <SummaryField label="First name" value={displayFirstName} />
                        <SummaryField label="Email" value={displayEmail} />
                        <SummaryField label="Location" value={personalDetails.location ?? ""} />
                      </dl>
                      <dl className="flex flex-1 flex-col gap-4">
                        <SummaryField label="Last name" value={displayLastName} />
                        <SummaryField label="Phone" value={personalDetails.phone ?? ""} />
                      </dl>
                    </div>
                  </SummaryCard>

                  <SummaryCard title="Availability" onEdit={() => wizard.goToStep(1)}>
                    <AvailabilityGrid value={availability.availability ?? []} selectedClassName="bg-border-default" />
                  </SummaryCard>

                  <SummaryCard title="Questions" onEdit={() => wizard.goToStep(2)}>
                    <dl className="flex flex-col gap-4">
                      {questions.map((question) => {
                        const value = questionValues[question.id]
                        const display = Array.isArray(value) ? value.join(", ") : value === true ? "Yes" : value === false ? "No" : (value ?? "")
                        return <SummaryField key={question.id} label={question.field_name} value={String(display)} />
                      })}
                      <div className="flex flex-col gap-1.5">
                        <dt className="text-body-sm text-muted-foreground">Resume</dt>
                        <dd>{resumePath ? <ResumeAttachmentChip file={resumeFile} /> : "—"}</dd>
                      </div>
                    </dl>
                  </SummaryCard>

                  <Alert className="items-start gap-x-2 border-border-default bg-background px-4 py-3">
                    <WarningIcon className="size-4 text-warning" />
                    <AlertTitle className="text-warning">Confirm your answers</AlertTitle>
                    <AlertDescription className="col-start-2 text-muted-foreground">
                      To prevent misidentification, please check that your responses are accurate.
                    </AlertDescription>
                    <label className="col-span-2 mt-2.5 flex w-full items-center gap-2 rounded-[6px] bg-muted p-2 text-body-sm">
                      <Checkbox
                        checked={consent.agreedToTerms === true}
                        onCheckedChange={(checked) => wizard.setStepValue(3, { agreedToTerms: checked === true })}
                        aria-invalid={Boolean(fieldError("agreedToTerms"))}
                        aria-describedby={describedBy("agreedToTerms")}
                        className="size-3.5 rounded-[2px] border-border-default"
                      />
                      I confirm that my answers were honest and true.
                    </label>
                  </Alert>
                  <FieldError id={errorId("agreedToTerms")} message={fieldError("agreedToTerms")} />

                  {submitError && (
                    <p role="alert" className="text-body-sm text-danger">
                      {submitError}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
          </div>
          {/* Masks the hard edge where content scrolls under the fixed header/footer, per the Figma comment on this step - only while there's actually more to scroll to in that direction. */}
          {showTopFade && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-muted to-transparent" />
          )}
          {showBottomFade && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-muted to-transparent" />
          )}
        </div>

        <div className="flex justify-end gap-2 pt-6">
          {!wizard.isFirstStep && (
            <Button
              type="button"
              variant="outline"
              onClick={wizard.prev}
              disabled={submitting}
              className={cn(NAV_BUTTON_CLASS, "border-border-default")}
            >
              <ArrowLeftIcon className="size-4" />
              Back
            </Button>
          )}
          <Button type="submit" disabled={submitting} className={NAV_BUTTON_CLASS}>
            {continueLabel}
            {!wizard.isLastStep && <ArrowRightIcon className="size-4" />}
          </Button>
        </div>
      </div>
    </form>
  )
}
