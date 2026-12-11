"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react"
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, Pencil } from "lucide-react"
import { cn } from "@/lib/utils"

import { AvailabilityGrid } from "@/components/common/availability-grid"
import { CustomFieldQuestions, toCustomFieldAnswers } from "@/components/common/custom-fields"
import type { QuestionValues } from "@/components/common/custom-fields"
import { clearDraft, ErrorMessage, useMultiStepWizard } from "@/components/common/forms"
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
  formatDateOfBirthInput,
  parseDateOfBirth,
  resumeSchema,
  volunteerOnboardingStepSchemas,
  type Availability,
  type Consent,
  type DateOfBirth,
  type PersonalDetails,
  type ResumeFile,
  type VolunteerOnboardingStepOne,
} from "../schemas/volunteerSchema"
import {
  RESUME_DRAFT_KEY,
  RESUME_NAME_DRAFT_KEY,
  RESUME_SIZE_DRAFT_KEY,
  type VolunteerOnboardingDraft,
} from "../utils/onboardingDraft"
import {
  signedWaiverKind,
  WAIVER_DRAFT_KEY,
  WAIVER_NAME_DRAFT_KEY,
  WAIVER_SIZE_DRAFT_KEY,
  type SignedWaiverFile,
} from "../utils/signedWaiver"
import { Required } from "./formFields"
import { ResumeAttachment, ResumeUpload } from "./ResumeUpload"
import { WaiverUpload } from "./WaiverUpload"

/**
 * Draft storage key, one per account: the draft holds a phone number, a date
 * of birth and a location, and a shared computer must not show it to whoever
 * signs in next.
 */
function draftFormId(userId: string | null): string {
  return `volunteer-onboarding:${userId ?? "signed-out"}`
}

/** The key every account used to share. Anything still under it is dropped. */
const LEGACY_FORM_ID = "volunteer-onboarding"

function errorId(name: string): string {
  return `${name}-error`
}

/** Onboarding fields use border/default, not the library's subtle edge (Figma comment on 125:1577). */
const FIELD_CLASS = "border-border-default"

/** Label (with the required marker), field and error, as the Basic Info frame stacks them. */
function Field({
  id,
  label,
  required = false,
  error,
  children,
}: {
  id: string
  label: string
  required?: boolean
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="gap-0.5">
        {label}
        {required && <Required />}
      </Label>
      {children}
      <ErrorMessage id={errorId(id)} message={error} />
    </div>
  )
}

/** The checkbox is about honest answers, so its message says that rather than the schema's "terms". */
const CONSENT_MESSAGE = "Confirm that your answers are honest and true to continue."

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
    <div className="flex w-full flex-col gap-4 rounded-xl border border-border-default p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-header-sm">{title}</h3>
        <Button type="button" variant="outline" size="icon" onClick={onEdit} aria-label={`Edit ${title}`}>
          <Pencil className="size-4" />
        </Button>
      </div>
      {children}
    </div>
  )
}

const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

/**
 * Review spells the month out ("2 February 1990"), so a date typed month-first
 * by mistake shows up as the wrong month instead of passing unnoticed.
 */
function formatDateOfBirthForReview(value: string | undefined): string {
  const isoDate = value ? parseDateOfBirth(value) : null
  return isoDate ? longDate.format(new Date(`${isoDate}T00:00:00Z`)) : (value ?? "")
}

function SummaryField({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <dt className="text-body-sm text-muted-foreground">{label}</dt>
      <dd className="text-body-md break-words text-foreground">{value || "—"}</dd>
    </div>
  )
}

/** Step title and subtitle; every step but Review has a divider under them. */
function StepHeading({ title, description, divider = true }: { title: string; description: ReactNode; divider?: boolean }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="text-header-lg">{title}</h2>
        <p className="text-body-lg text-muted-foreground">{description}</p>
      </div>
      {divider && <hr className="border-border" />}
    </>
  )
}

const STEP_LABELS = ["Basic Info", "Availability", "Questions", "Review"]

/**
 * The step bar as drawn on the Review frames (1182:3418): equal columns, a
 * grey circle with a check for finished steps, a thin line from each step to
 * the next, and the current step in a lighter rounded tab. The earlier frames
 * repeat "3" and keep Basic Info current throughout, which reads as a slip.
 * On a phone only the current step's label shows.
 */
function Stepper({ currentStepIndex }: { currentStepIndex: number }) {
  return (
    <ol aria-label="Application steps" className="flex h-16 shrink-0 items-center border-b border-border-default bg-secondary px-2">
      {STEP_LABELS.map((label, index) => {
        const done = index < currentStepIndex
        const current = index === currentStepIndex
        return (
          <li
            key={label}
            aria-current={current ? "step" : undefined}
            className={cn("flex h-14 min-w-0 flex-1 items-center rounded-xl", current && "bg-background")}
          >
            <span aria-hidden className={cn("h-px flex-1 bg-border max-sm:invisible", index === 0 && "invisible")} />
            <span className="flex shrink-0 items-center gap-2 px-2">
              <span
                aria-hidden
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] leading-none font-medium",
                  current ? "bg-primary text-primary-foreground" : "bg-tertiary text-muted-foreground"
                )}
              >
                {done ? <CheckIcon className="size-2.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  "text-body-sm whitespace-nowrap",
                  current ? "font-medium text-foreground" : "text-muted-foreground max-sm:sr-only"
                )}
              >
                {label}
                {done && <span className="sr-only"> (done)</span>}
              </span>
            </span>
            <span
              aria-hidden
              className={cn("h-px flex-1 bg-border max-sm:invisible", index === STEP_LABELS.length - 1 && "invisible")}
            />
          </li>
        )
      })}
    </ol>
  )
}

interface VolunteerOnboardingWizardProps {
  displayFirstName?: string
  displayLastName?: string
  displayEmail?: string
  /** The signed-in account, which the browser draft is kept under. */
  userId?: string | null
  /** Already created in an earlier visit, or null for a brand-new applicant. */
  initialVolunteerId?: string | null
  /** What the existing profile already says, so nobody retypes it. Date of birth as stored, YYYY-MM-DD. */
  initialProfile?: (Partial<PersonalDetails> & Partial<DateOfBirth> & Partial<Availability>) | null
  /** The caller's organization's application questions. */
  questions?: CustomField[]
  /** A previously saved in-progress draft of the Questions step, if any. */
  initialDraft?: VolunteerOnboardingDraft | null
  /** The organization has a waiver: Questions asks for a signed copy, and submitting needs one. */
  requiresWaiver?: boolean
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
 * one a returning visitor with an existing application sees. An organization
 * that accepts applications automatically has already approved it by then,
 * so that screen is "You're in!", with the way to the dashboard.
 *
 * When the organization has a waiver (`requiresWaiver`), Questions also asks
 * for a signed copy, and Review lists it.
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
  requiresWaiver = false,
}: VolunteerOnboardingWizardProps = {}) {
  const router = useRouter()
  const formId = draftFormId(userId)
  const wizard = useMultiStepWizard({
    totalSteps: 4,
    initialStep: initialVolunteerId ? 2 : 0,
    formId,
    stepSchemas: volunteerOnboardingStepSchemas,
    initialValues: [
      {
        phone: initialProfile?.phone ?? "",
        location: initialProfile?.location ?? "",
        dateOfBirth: formatDateOfBirthInput(initialProfile?.dateOfBirth),
      },
      { availability: initialProfile?.availability ?? [] },
      // Seeded from a server-loaded draft too (a fresh browser has no local
      // draft), or the step's value would stay empty under a visible resume.
      { resumePath: initialDraft?.resumePath ?? "" },
      { agreedToTerms: false },
    ],
  })

  const [volunteerId, setVolunteerId] = useState(initialVolunteerId)
  const [questionValues, setQuestionValues] = useState<QuestionValues>(initialDraft?.responses ?? {})
  const [questionErrors, setQuestionErrors] = useState<Record<string, string[]>>({})
  const [resumePath, setResumePath] = useState<string | null>(initialDraft?.resumePath ?? null)
  const [resumeFile, setResumeFile] = useState<ResumeFile | null>(initialDraft?.resumeFile ?? null)
  const [waiver, setWaiver] = useState<SignedWaiverFile | null>(initialDraft?.waiver ?? null)
  const [waiverError, setWaiverError] = useState<string | null>(null)
  // The resume's message when Questions stops for another reason first (see handleQuestionsNext).
  const [resumeError, setResumeError] = useState<string | null>(null)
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

  // As typed: the date of birth stays DD/MM/YYYY here, and the server stores it as a date.
  const personalDetails = (wizard.values[0] ?? {}) as Partial<VolunteerOnboardingStepOne>
  const availability = (wizard.values[1] ?? {}) as Partial<Availability>
  const consent = (wizard.values[3] ?? {}) as Partial<Consent>

  function fieldError(name: string): string | undefined {
    return wizard.errors?.[name]
  }

  function describedBy(name: string): string | undefined {
    return fieldError(name) ? errorId(name) : undefined
  }

  function updatePersonalDetails(patch: Partial<VolunteerOnboardingStepOne>) {
    wizard.setStepValue(0, { ...personalDetails, ...patch })
  }

  /** What every editable Basic Info field shares: its value, and its error once there is one. */
  function detailInput(name: keyof VolunteerOnboardingStepOne) {
    return {
      id: name,
      size: "lg" as const,
      className: FIELD_CLASS,
      value: personalDetails[name] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement>) => updatePersonalDetails({ [name]: event.target.value }),
      "aria-required": true,
      "aria-invalid": Boolean(fieldError(name)),
      "aria-describedby": describedBy(name),
    }
  }

  function updateResumePath(path: string | null, file: ResumeFile | null) {
    setResumePath(path)
    setResumeFile(file)
    setResumeError(null)
    wizard.setStepValue(2, { resumePath: path ?? "" })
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

  function updateWaiver(file: SignedWaiverFile | null) {
    setWaiver(file)
    setWaiverError(null)
  }

  /**
   * Validates the organization's custom questions (dynamic, not a static
   * schema) alongside the fixed resume field and, when the organization has
   * one, the signed waiver.
   */
  function handleQuestionsNext() {
    const answers = toCustomFieldAnswers(questions, questionValues)
    const validated = validateCustomFieldAnswers(questions, answers)
    setQuestionErrors(validated.ok ? {} : validated.fieldErrors)
    const waiverMissing = requiresWaiver && !waiver
    setWaiverError(waiverMissing ? "Attach the signed waiver" : null)

    // The answers and the waiver aren't in the step's schema, so the wizard
    // would move on without them: stay on Questions, and check the resume
    // here too, so a missing resume and a missing answer show up together
    // rather than one hiding behind the other.
    if (!validated.ok || waiverMissing) {
      const resume = resumeSchema.safeParse({ resumePath: resumePath ?? "" })
      setResumeError(resume.success ? null : (resume.error.issues[0]?.message ?? "Attach your resume as a PDF"))
      return
    }
    setResumeError(null)
    const result = wizard.next()
    if (!result.success) return

    void saveDraftAction({
      ...answers,
      [RESUME_DRAFT_KEY]: resumePath ?? "",
      ...(resumePath && resumeFile
        ? { [RESUME_NAME_DRAFT_KEY]: resumeFile.name, [RESUME_SIZE_DRAFT_KEY]: resumeFile.size }
        : {}),
      ...(requiresWaiver && waiver
        ? { [WAIVER_DRAFT_KEY]: waiver.path, [WAIVER_NAME_DRAFT_KEY]: waiver.name, [WAIVER_SIZE_DRAFT_KEY]: waiver.size }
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
        consent.agreedToTerms === true,
        // Name and size only, for staff; the stored file keeps its random name.
        resumePath && resumeFile ? resumeFile : undefined,
        requiresWaiver && waiver ? { path: waiver.path, name: waiver.name } : undefined
      )
      if (!submission.ok) {
        // The signed waiver is missing or its upload is gone: back to Questions, where it's attached.
        const waiverProblem = submission.error.type === "validation" ? submission.error.fieldErrors.waiver?.[0] : undefined
        if (waiverProblem) {
          setWaiverError(waiverProblem)
          wizard.goToStep(2)
          return
        }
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
    if (wizard.currentStepIndex === 0) wizard.next()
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

  const consentError = fieldError("agreedToTerms") ? CONSENT_MESSAGE : undefined

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        handleContinue()
      }}
      className="flex h-full min-h-0 flex-1 flex-col"
    >
      <Stepper currentStepIndex={wizard.currentStepIndex} />

      <div className="flex min-h-0 flex-1 flex-col bg-canvas p-6 sm:p-14">
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div
            ref={scrollRef}
            onScroll={updateScrollFades}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="m-auto flex w-full max-w-[502px] flex-col gap-8">
              {wizard.currentStepIndex === 0 && (
                <>
                  <StepHeading
                    title="Basic Info"
                    description="Tell us a bit about yourself and how you’d like to help."
                  />
                  {/* Figma 1165:15638: names, then Date of birth beside Phone, then Email and Location full width. */}
                  <div className="flex flex-col gap-6">
                    <div className="grid gap-6 sm:grid-cols-2">
                      <Field id="firstName" label="First name">
                        <Input id="firstName" size="lg" className={FIELD_CLASS} value={displayFirstName} readOnly />
                      </Field>
                      <Field id="lastName" label="Last name">
                        <Input id="lastName" size="lg" className={FIELD_CLASS} value={displayLastName} readOnly />
                      </Field>
                    </div>
                    <div className="grid gap-6 sm:grid-cols-2">
                      <Field id="dateOfBirth" label="Date of birth" required error={fieldError("dateOfBirth")}>
                        {/* A plain text field, as drawn. The placeholder can't say which part is the day, so the
                            hint tells screen readers and the error message says it to everyone. */}
                        <Input
                          {...detailInput("dateOfBirth")}
                          autoComplete="bday"
                          placeholder="02/02/2026"
                          aria-describedby={
                            fieldError("dateOfBirth") ? `${errorId("dateOfBirth")} dateOfBirth-format` : "dateOfBirth-format"
                          }
                        />
                        <span id="dateOfBirth-format" className="sr-only">
                          Day, month, year, for example 25/12/1990
                        </span>
                      </Field>
                      <Field id="phone" label="Phone number" required error={fieldError("phone")}>
                        <Input {...detailInput("phone")} type="tel" autoComplete="tel" placeholder="123-456-789" />
                      </Field>
                    </div>
                    <Field id="email" label="Email" required>
                      <Input id="email" type="email" size="lg" className={FIELD_CLASS} value={displayEmail} readOnly />
                    </Field>
                    <Field id="location" label="Location" required error={fieldError("location")}>
                      <Input {...detailInput("location")} placeholder="Enter your primary location" />
                    </Field>
                  </div>
                </>
              )}

              {wizard.currentStepIndex === 1 && (
                <>
                  <StepHeading title="Availability" description="Let us know when you’re available to help." />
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
                    <ErrorMessage id={errorId("availability")} message={fieldError("availability")} />
                  </fieldset>

                  <ErrorMessage message={submitError} />
                </>
              )}

              {wizard.currentStepIndex === 2 && volunteerId && (
                <>
                  {/* Figma's intro is the organisation's own voice ("At Blueprint, we pride ourselves…");
                      there is no organisation setting for it yet, so this stays neutral. */}
                  <StepHeading title="Questions" description="Answer a few questions so we can get to know you." />
                  <div className="flex flex-col gap-4">
                    <CustomFieldQuestions
                      questions={questions}
                      values={questionValues}
                      errors={questionErrors}
                      disabled={submitting}
                      className="gap-4"
                      textareaPlaceholder="Type your response here."
                      showRequiredMarkers={false}
                      controlClassName="rounded-sm border-border-default"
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
                      error={fieldError("resumePath") ?? resumeError ?? undefined}
                    />

                    {requiresWaiver && (
                      <WaiverUpload
                        value={waiver}
                        onChange={updateWaiver}
                        disabled={submitting}
                        error={waiverError ?? undefined}
                      />
                    )}
                  </div>
                </>
              )}

              {wizard.currentStepIndex === 3 && (
                <>
                  <StepHeading
                    title="Review"
                    description="Make sure everything looks right before you submit."
                    divider={false}
                  />
                  <div className="flex flex-col gap-6">
                    <SummaryCard title="Basic Info" onEdit={() => wizard.goToStep(0)}>
                      <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
                        <SummaryField label="First name" value={displayFirstName} />
                        <SummaryField label="Last name" value={displayLastName} />
                        <SummaryField label="Email" value={displayEmail} />
                        <SummaryField label="Phone" value={personalDetails.phone ?? ""} />
                        <SummaryField label="Location" value={personalDetails.location ?? ""} />
                        {/* Not on the Review frames, which predate the field; it fills the cell beside Location. */}
                        <SummaryField
                          label="Date of birth"
                          value={formatDateOfBirthForReview(personalDetails.dateOfBirth)}
                        />
                      </dl>
                    </SummaryCard>

                    <SummaryCard title="Availability" onEdit={() => wizard.goToStep(1)}>
                      <div className="flex flex-col gap-1.5">
                        {/* The grid's own caption says this to screen readers. */}
                        <p aria-hidden className="text-body-sm text-muted-foreground">
                          Weekly availability
                        </p>
                        <AvailabilityGrid value={availability.availability ?? []} selectedClassName="bg-border-default" />
                      </div>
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
                          <dd>{resumePath ? <ResumeAttachment file={resumeFile} /> : "—"}</dd>
                        </div>
                        {requiresWaiver && (
                          <div className="flex flex-col gap-1.5">
                            <dt className="text-body-sm text-muted-foreground">Waiver</dt>
                            <dd>
                              {waiver ? (
                                <ResumeAttachment
                                  file={waiver}
                                  fallbackName="Signed waiver"
                                  kind={signedWaiverKind(waiver.path)}
                                />
                              ) : (
                                "—"
                              )}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </SummaryCard>

                    <div className="flex flex-col gap-1.5">
                      <Alert variant="warning" className="items-start">
                        <WarningIcon className="size-4" />
                        <AlertTitle>Confirm your answers</AlertTitle>
                        <AlertDescription>
                          To prevent misidentification, please check that your responses are accurate.
                        </AlertDescription>
                        <label className="col-span-2 mt-2.5 flex w-full items-center gap-2 rounded-sm bg-secondary p-2 text-body-sm text-foreground">
                          <Checkbox
                            checked={consent.agreedToTerms === true}
                            onCheckedChange={(checked) => wizard.setStepValue(3, { agreedToTerms: checked === true })}
                            aria-invalid={Boolean(consentError)}
                            aria-describedby={consentError ? errorId("agreedToTerms") : undefined}
                          />
                          I confirm that my answers were honest and true.
                        </label>
                      </Alert>
                      <ErrorMessage id={errorId("agreedToTerms")} message={consentError} />
                    </div>

                    <ErrorMessage message={submitError} />
                  </div>
                </>
              )}
            </div>
          </div>
          {/* Masks the hard edge where content scrolls under the fixed header/footer, per the Figma comment on this step - only while there's actually more to scroll to in that direction. */}
          {showTopFade && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-canvas to-transparent" />
          )}
          {showBottomFade && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-canvas to-transparent" />
          )}
        </div>

        <div className="flex justify-end gap-2 pt-6">
          {!wizard.isFirstStep && (
            <Button type="button" variant="outline" size="lg" onClick={wizard.prev} disabled={submitting}>
              <ArrowLeftIcon />
              Back
            </Button>
          )}
          <Button type="submit" size="lg" disabled={submitting}>
            {continueLabel}
            {!wizard.isLastStep && <ArrowRightIcon />}
          </Button>
        </div>
      </div>
    </form>
  )
}
