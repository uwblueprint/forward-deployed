"use client"

import { useEffect, useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRightIcon,
  CalendarIcon,
  ChevronDownIcon,
  CircleXIcon,
  HeartHandshakeIcon,
  InfoIcon,
  MailIcon,
  MapPinIcon,
  PartyPopperIcon,
  SignpostIcon,
  TriangleAlertIcon,
  UserRoundIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

import { DocumentLink, LocationPill, StatusChip } from "@/components/common/data-display"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import type { QuestionValues } from "@/components/common/custom-fields"
import { CustomFieldQuestions, toCustomFieldAnswers } from "@/components/common/custom-fields"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  ModalBody,
  ModalFooter,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { formatFileSize } from "@/lib/format"

import { cancelRegistrationAction, registerForEventAction } from "../api/actions"
import type { EventDetails, MyRegistration } from "../api/eventDetails"
import { deriveEventState } from "../utils/eventState"
import { formatEventDay } from "../utils/formatEvent"
import { formatCompactTimeRange } from "../utils/formatStaffEvent"
import { validateRegistrationAnswers } from "../utils/registrationQuestions"
import { eventCoverUrl, isEventOver } from "../utils/volunteerEvents"
import { EventModalHeader } from "./EventModal"
import { EventStatusChip, eventChip } from "./EventStatusChip"
import { EventThumbnail } from "./EventThumbnail"
import {
  RegistrationFileField,
  RolePicker,
  WaiverField,
  discardRegistrationUpload,
  isRoleFull,
  type UploadedFile,
} from "./RegistrationFields"
import {
  GENERIC_ERROR,
  cancellationErrorMessage,
  ineligibleMessage,
  registrationErrorMessage,
} from "./registrationMessages"
import { EligibilityNotice } from "./EligibilityNotice"

type Feedback = { tone: "error" | "info"; message: string }

type Extras = "roles" | "documents" | "waiver" | "impact" | "contactEmail"

interface EventDetailProps extends Omit<EventDetails, Extras>, Partial<Pick<EventDetails, Extras>> {
  /** The server's clock at render, so server and client agree on open/closed. */
  now: number
  /**
   * "modal" fills the Figma modal parts (inside EventModal: a bottom sheet on a
   * phone); "page" is the standalone /events/[id] page, whose title is the h1.
   */
  variant?: "page" | "modal"
  className?: string
}

const CLOSED_LABELS = {
  closed: "Registration closed",
  full: "Event full",
  unavailable: "Unavailable",
} as const

// Past this length the phone layout clamps the description to two lines with "Read more".
const READ_MORE_CHARS = 120

const ATTACH_AGAIN = "Attach your files again before you resubmit."
// Refusals that resubmitting can't change: no point asking for the files again.
const FINAL_REFUSALS = new Set(["already-registered", "already-pending", "rejected", "not-eligible", "no-profile", "event-not-found"])

/** "Register for Event", or "View completed event" once it is over (Figma modal headings). */
export function eventModalTitle(over: boolean): string {
  return over ? "View completed event" : "Register for Event"
}

/** Hours as "242", "2.5": one decimal at most. */
function formatHours(hours: number) {
  return String(Math.round(hours * 10) / 10)
}

/**
 * Figma "Event-modal": step 1 shows the event; step 2 ("Registration") asks
 * for the signed waiver, a role and the registration questions (the
 * organization's, then the event's), and is skipped when there is nothing to
 * ask; then the outcome. A sign-up lands as a spot ("Your spot is secured!"
 * with any additional directions) or, when the event requires approval or is
 * full with a waitlist, waits for staff ("Your application is in review",
 * "You're on the waitlist"); either can be cancelled. A completed event reads
 * "View completed event" with its Total Impact. Used both in the modal and on
 * the standalone /events/[id] page; on a phone the action bar stays at the
 * bottom of the screen.
 */
export function EventDetail({
  event,
  questions,
  registration: initialRegistration,
  volunteerStatus,
  roles = [],
  documents = [],
  waiver = null,
  impact = null,
  contactEmail = null,
  now,
  variant = "page",
  className,
}: EventDetailProps) {
  const router = useRouter()
  const titleId = useId()

  // Local after a register/cancel; follows the server again after router.refresh().
  const [registration, setRegistration] = useState<MyRegistration | null>(initialRegistration)
  const [syncedRegistration, setSyncedRegistration] = useState(initialRegistration)
  if (initialRegistration !== syncedRegistration) {
    setSyncedRegistration(initialRegistration)
    setRegistration(initialRegistration)
  }
  // A waiver signed in this visit stays signed, whatever the next refresh brings.
  const [signedNow, setSignedNow] = useState(false)

  const [step, setStep] = useState<"details" | "questions">("details")
  const [values, setValues] = useState<QuestionValues>({})
  const [files, setFiles] = useState<Record<string, UploadedFile>>({})
  const [roleId, setRoleId] = useState<string | null>(null)
  const [waiverFile, setWaiverFile] = useState<UploadedFile | null>(null)
  const [uploading, setUploading] = useState(0)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState<"register" | "cancel" | null>(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  // The button just pressed (Submit, Cancel registration) gives way to the
  // outcome's own, so keyboard focus would fall out of the dialog: it moves to
  // the action bar's first button instead (the toast announces the outcome).
  const actionsRef = useRef<HTMLDivElement>(null)
  const refocusActions = useRef(false)
  useEffect(() => {
    if (!refocusActions.current) return
    refocusActions.current = false
    actionsRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus()
  })

  // Uploads no sign-up has named yet, removed if the volunteer walks away.
  const unsent = useRef<UploadedFile[]>([])
  useEffect(() => {
    unsent.current = [...Object.values(files), ...(waiverFile ? [waiverFile] : [])]
  }, [files, waiverFile])
  useEffect(() => {
    const pendingUploads = unsent
    return () => pendingUploads.current.forEach(discardRegistrationUpload)
  }, [])

  const cancelled = event.status === "cancelled"
  const over = isEventOver(event, now)
  const status = registration?.status
  const registered = status === "registered"
  const pending = status === "pending"
  const rejected = status === "rejected"
  const attended = registration?.attendance_status === "attended"
  // Re-registering keeps the original answers and role (registerForEvent never
  // rewrites them), so a returning volunteer skips them.
  const returning = status === "cancelled"
  const eligible = volunteerStatus === "approved"
  const state = deriveEventState(event, now).registration
  // A full event with a waitlist still takes sign-ups; they wait for staff.
  const joinsWaitlist = state === "full" && event.waitlist_enabled
  const signUpOpen = state === "open" || joinsWaitlist
  const holdsSignup = registered || pending || rejected
  const canRegister = !cancelled && !over && !holdsSignup && eligible && signUpOpen
  const chip = eventChip(event, now, { eligible, registered, attended, pending, rejected, context: "detail" })
  // Why they can't sign up here, when it isn't already plain from the event itself.
  const showEligibility = !cancelled && !over && !holdsSignup && signUpOpen && ineligibleMessage(volunteerStatus) !== null

  const formQuestions = returning ? [] : questions
  const formRoles = returning ? [] : roles
  const waiverNeeded = waiver !== null && !waiver.signed && !signedNow
  const needsForm = formQuestions.length > 0 || formRoles.length > 0 || waiverNeeded
  const myRole = registration?.role_id ? roles.find((role) => role.id === registration.role_id) : undefined
  const Title = variant === "page" ? "h1" : "h2"
  const cover = eventCoverUrl(event)

  /** After a failed sign-up the server has removed its uploads, so the form lets go of them too. */
  function forgetUploads(): boolean {
    const had = Object.keys(files).length > 0 || waiverFile !== null
    setFiles({})
    setWaiverFile(null)
    setValues((current) => {
      const next = { ...current }
      for (const question of questions) if (question.field_type === "file") delete next[question.id]
      return next
    })
    return had
  }

  function checkForm(answers: Record<string, unknown>): Record<string, string[]> {
    const checked = validateRegistrationAnswers(formQuestions, answers)
    const errors: Record<string, string[]> = checked.ok ? {} : { ...checked.fieldErrors }
    if (formRoles.length > 0 && !roleId) errors.roleId = ["Choose a role"]
    if (waiverNeeded && !waiverFile) errors.waiver = ["Upload your signed waiver"]
    return errors
  }

  async function submitRegistration() {
    const answers = toCustomFieldAnswers(formQuestions, values)
    const errors = checkForm(answers)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setFeedback({ tone: "error", message: "Check your answers and try again." })
      return
    }

    setBusy("register")
    setFeedback(null)
    setFieldErrors({})
    const extras = {
      roleId: formRoles.length > 0 ? roleId : null,
      signedWaiver: waiverNeeded && waiverFile ? { path: waiverFile.path, fileName: waiverFile.name, fileSize: waiverFile.size } : null,
    }
    try {
      const result = await registerForEventAction(event.id, answers, extras)
      if (result.ok) {
        const outcome = result.data.status
        // These files are the registration's now: nothing to clean up.
        unsent.current = []
        refocusActions.current = true
        setRegistration({ id: result.data.id, status: outcome, role_id: extras.roleId ?? registration?.role_id ?? null })
        if (waiverNeeded) setSignedNow(true)
        setStep("details")
        setValues({})
        setFiles({})
        setWaiverFile(null)
        toast.success("Submission success!", {
          description:
            outcome !== "pending"
              ? `You're registered for ${event.title}.`
              : event.requires_approval
                ? `Your request to join ${event.title} is in review.`
                : `You're on the waitlist for ${event.title}.`,
        })
        router.refresh()
        return
      }

      const { error } = result
      // The server removed this attempt's uploads (registerForEvent), so they must be attached again.
      const attachAgain = forgetUploads()
      if (error.type === "validation") {
        // "answers" is the database's own check; its message isn't for users.
        const { answers: databaseCheck, ...perField } = error.fieldErrors
        setFieldErrors(perField)
        const message =
          databaseCheck && Object.keys(perField).length === 0
            ? "The registration questions changed. Refresh the page and try again."
            : registrationErrorMessage(error, volunteerStatus)
        setFeedback({ tone: "error", message: attachAgain ? `${message} ${ATTACH_AGAIN}` : message })
        return
      }
      if (error.type === "waiver-required") {
        setFieldErrors({ waiver: ["Upload your signed waiver"] })
      }
      if (
        error.type === "already-registered" ||
        error.type === "already-pending" ||
        error.type === "rejected" ||
        error.type === "full" ||
        error.type === "role-full" ||
        error.type === "not-eligible"
      ) {
        router.refresh()
      }
      const message = registrationErrorMessage(error, volunteerStatus)
      setFeedback({
        tone: error.type === "already-registered" || error.type === "already-pending" ? "info" : "error",
        message: attachAgain && !FINAL_REFUSALS.has(error.type) ? `${message} ${ATTACH_AGAIN}` : message,
      })
    } catch {
      // The request may never have reached the server: let go of the uploads here.
      unsent.current.forEach(discardRegistrationUpload)
      const attachAgain = forgetUploads()
      setFeedback({ tone: "error", message: attachAgain ? `${GENERIC_ERROR} ${ATTACH_AGAIN}` : GENERIC_ERROR })
    } finally {
      setBusy(null)
    }
  }

  async function cancel() {
    if (!registration) return
    const wasPending = registration.status === "pending"
    setConfirmingCancel(false)
    setBusy("cancel")
    setFeedback(null)
    try {
      const result = await cancelRegistrationAction(registration.id)
      if (result.ok) {
        refocusActions.current = true
        setRegistration({ ...registration, status: "cancelled" })
        toast({
          title: "Registration cancelled",
          description: wasPending
            ? `You withdrew your sign-up for ${event.title}.`
            : `You gave up your spot at ${event.title}.`,
        })
        router.refresh()
      } else {
        setFeedback({ tone: "error", message: cancellationErrorMessage(result.error) })
      }
    } catch {
      setFeedback({ tone: "error", message: GENERIC_ERROR })
    } finally {
      setBusy(null)
    }
  }

  function onRegisterClick() {
    if (step === "details" && needsForm) {
      setFeedback(null)
      setStep("questions")
      return
    }
    void submitRegistration()
  }

  /** An answer changed: its error from the last Submit no longer applies. */
  function clearFieldError(key: string) {
    setFieldErrors((current) => {
      if (!(key in current)) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function setFile(questionId: string, file: UploadedFile | null) {
    clearFieldError(questionId)
    setFiles((current) => {
      const next = { ...current }
      if (file) next[questionId] = file
      else delete next[questionId]
      return next
    })
    setValues((current) => ({ ...current, [questionId]: file?.path ?? "" }))
  }

  const trackUpload = (active: boolean) => setUploading((count) => count + (active ? 1 : -1))

  const banner = cancelled ? null : registered && !over ? (
    <Alert variant="success" role={undefined}>
      <PartyPopperIcon aria-hidden />
      <AlertTitle>Your spot is secured!</AlertTitle>
      {event.additional_directions && (
        <AlertDescription className="flex flex-col gap-1">
          <span className="text-caption-md text-muted-foreground">Additional directions</span>
          <span className="whitespace-pre-line text-foreground">{event.additional_directions}</span>
        </AlertDescription>
      )}
    </Alert>
  ) : pending && !over ? (
    event.requires_approval ? (
      <Alert variant="info" role={undefined}>
        <InfoIcon aria-hidden />
        <AlertTitle>Your application is in review</AlertTitle>
        <AlertDescription className="text-foreground">
          Staff review each sign-up for this event. Your status here changes once they decide.
        </AlertDescription>
      </Alert>
    ) : (
      <Alert variant="warning" role={undefined}>
        <InfoIcon aria-hidden />
        <AlertTitle>You&apos;re on the waitlist</AlertTitle>
        <AlertDescription className="text-foreground">
          If a spot opens up, staff can move you in. Your status here changes when they do.
        </AlertDescription>
      </Alert>
    )
  ) : rejected && !over ? (
    <Alert variant="destructive" role={undefined}>
      <CircleXIcon aria-hidden />
      <AlertTitle>Your registration wasn&apos;t accepted</AlertTitle>
      <AlertDescription className="text-foreground">
        The organizer didn&apos;t accept your sign-up for this event.
      </AlertDescription>
    </Alert>
  ) : null

  const details = (
    <>
      {over && impact && <TotalImpact impact={impact} />}
      <h3 className="text-header-sm">Event Details</h3>
      <DetailRow icon={<CalendarIcon />} label="Date">
        <span className="text-foreground">{formatEventDay(event)}</span>
        <span className="ml-3">{formatCompactTimeRange(event)}</span>
      </DetailRow>
      <DetailRow icon={<MapPinIcon />} label="Location">
        <LocationPill location={event.location} className="flex-1" />
      </DetailRow>
      {myRole && (
        <DetailRow icon={<UserRoundIcon />} label="Your role">
          <span className="text-foreground">{myRole.name}</span>
        </DetailRow>
      )}
      {/* Figma's newest event frame shows directions in Event Details; once registered they move into the banner. */}
      {event.additional_directions && !(registered && !over && !cancelled) && (
        <div className="flex flex-col gap-1 rounded-lg bg-muted p-3">
          <h4 className="flex items-center gap-1.5 text-body-sm text-muted-foreground">
            Additional directions <SignpostIcon aria-hidden className="size-4" />
          </h4>
          <p className="text-body-md whitespace-pre-line">{event.additional_directions}</p>
        </div>
      )}
      {event.requirements && (
        <div className="flex flex-col gap-1">
          <h4 className="text-body-md text-muted-foreground">Requirements</h4>
          <p className="text-body-md whitespace-pre-line">{event.requirements}</p>
        </div>
      )}
      {documents.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-body-md text-muted-foreground">Documents</h4>
          <ul aria-label="Event documents" className="flex flex-wrap gap-2">
            {documents.map((document) => (
              <li key={document.id}>
                <DocumentLink
                  href={`/events/${event.id}/documents/${document.id}`}
                  name={document.title}
                  detail={document.file_size ? formatFileSize(document.file_size) : undefined}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )

  const form = (
    <form
      className="flex flex-col gap-5"
      noValidate
      aria-labelledby={`${titleId}-registration`}
      onSubmit={(e) => {
        e.preventDefault()
        void submitRegistration()
      }}
    >
      <h3 id={`${titleId}-registration`} className="text-header-sm">
        Registration
      </h3>
      {waiverNeeded && (
        <WaiverField
          eventId={event.id}
          value={waiverFile}
          onChange={(file) => {
            clearFieldError("waiver")
            setWaiverFile(file)
          }}
          onBusyChange={trackUpload}
          error={fieldErrors.waiver?.[0]}
          disabled={busy !== null}
        />
      )}
      {formRoles.length > 0 && (
        <RolePicker
          roles={formRoles}
          value={roleId}
          onChange={(id) => {
            clearFieldError("roleId")
            setRoleId(id)
          }}
          error={fieldErrors.roleId?.[0]}
          disabled={busy !== null}
        />
      )}
      {formQuestions.map((question) =>
        question.field_type === "file" ? (
          <RegistrationFileField
            key={question.id}
            kind="answer"
            label={question.field_name}
            required={question.required}
            description={question.description}
            value={files[question.id] ?? null}
            onChange={(file) => setFile(question.id, file)}
            onBusyChange={trackUpload}
            error={fieldErrors[question.id]?.[0]}
            disabled={busy !== null}
          />
        ) : (
          // One question at a time, so file questions keep their place in the order.
          <CustomFieldQuestions
            key={question.id}
            questions={[question]}
            values={values}
            errors={fieldErrors}
            disabled={busy !== null}
            onChange={(id, value) => {
              clearFieldError(id)
              setValues((current) => ({ ...current, [id]: value }))
            }}
          />
        )
      )}
    </form>
  )

  const body = (
    <div className="grid min-h-full bg-linear-to-b from-selected to-canvas md:grid-cols-[2fr_3fr]">
      {/* In the phone sheet the close button floats at the top right, over this column. */}
      <section aria-labelledby={titleId} className={cn("flex flex-col gap-3 p-4 sm:p-6", variant === "modal" && "max-sm:pr-12")}>
        <EventThumbnail src={cover} className="mb-3 aspect-square size-auto w-full max-w-80 self-center rounded-xl max-md:max-w-none" />
        <Title id={titleId} className="text-header-lg">
          {event.title}
        </Title>
        {event.host_name && (
          <p className="flex flex-wrap items-center gap-2 text-body-md text-muted-foreground">
            <span>
              Hosted by <span className="text-foreground">{event.host_name}</span>
            </span>
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                aria-label={`Email ${event.host_name}`}
                className={buttonVariants({ variant: "outline", size: "icon-sm", shape: "circle" })}
              >
                <MailIcon aria-hidden />
              </a>
            )}
          </p>
        )}
        {event.description && <Description text={event.description} />}
        {event.category && <StatusChip>{event.category}</StatusChip>}
      </section>

      <div className="px-4 pb-4 sm:p-6 md:pl-0">
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-background p-4 sm:p-6">
          {banner}
          {cancelled && <FeedbackAlert feedback={{ tone: "info", message: "This event was cancelled." }} />}
          {showEligibility && <EligibilityNotice status={volunteerStatus} />}

          {step === "details" ? details : form}

          {/* Always mounted so screen readers announce each new message. */}
          <div aria-live="polite" aria-atomic="true" className="empty:hidden">
            {feedback && <FeedbackAlert feedback={feedback} />}
          </div>
        </section>
      </div>
    </div>
  )

  const allRolesFull = formRoles.length > 0 && formRoles.every(isRoleFull)
  const mainLabel =
    busy === "register"
      ? "Submitting…"
      : !signUpOpen
        ? CLOSED_LABELS[state as keyof typeof CLOSED_LABELS]
        : step === "questions"
          ? "Submit"
          : joinsWaitlist
            ? "Register for waitlist"
            : event.requires_approval
              ? "Request to join"
              : "Register"

  // Phone: the chip and the button share the bar half and half (Figma iPhone sheet).
  const actions = (
    <>
      <EventStatusChip chip={chip} size="lg" className="justify-center max-sm:flex-1" />
      {cancelled || rejected ? null : over ? (
        <Button size="lg" disabled className="max-sm:flex-1">
          This event is completed
        </Button>
      ) : registered || pending ? (
        <>
          <Button
            size="lg"
            variant="destructive"
            className="max-sm:flex-1"
            disabled={busy !== null}
            onClick={() => setConfirmingCancel(true)}
          >
            {busy === "cancel" ? "Cancelling…" : "Cancel registration"}
          </Button>
          <Dialog open={confirmingCancel} onOpenChange={setConfirmingCancel}>
            {/* Back to the action bar, not to the button that opened this: a cancel replaces it. */}
            <DialogContent
              showCloseButton={false}
              finalFocus={() => actionsRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? false}
            >
              <DialogHeader>
                <DialogTitle>Cancel your registration?</DialogTitle>
                <DialogDescription>
                  {pending
                    ? event.requires_approval
                      ? `You'll withdraw your request to join ${event.title}.`
                      : `You'll leave the waitlist for ${event.title}.`
                    : `You'll give up your spot at ${event.title}. If spots are still open, you can register again later.`}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="outline" />}>Keep registration</DialogClose>
                <Button variant="destructive" onClick={() => void cancel()}>
                  Cancel registration
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <>
          {step === "questions" && (
            <Button
              variant="outline"
              size="lg"
              className="max-sm:flex-1"
              disabled={busy !== null}
              onClick={() => setStep("details")}
            >
              Back
            </Button>
          )}
          <Button
            size="lg"
            className="max-sm:flex-1"
            disabled={!canRegister || busy !== null || uploading > 0 || (step === "questions" && allRolesFull)}
            onClick={onRegisterClick}
          >
            {mainLabel}
            {busy === null && canRegister && <ArrowRightIcon aria-hidden data-icon="inline-end" />}
          </Button>
        </>
      )}
    </>
  )

  if (variant === "modal") {
    return (
      <>
        <EventModalHeader title={eventModalTitle(over)} />
        <ModalBody className={cn("p-0", className)}>{body}</ModalBody>
        <ModalFooter ref={actionsRef} className="flex-row flex-wrap items-center">
          {actions}
        </ModalFooter>
      </>
    )
  }

  return (
    <div className={cn("flex flex-col", className)}>
      {body}
      <footer
        ref={actionsRef}
        className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background p-4"
      >
        {actions}
      </footer>
    </div>
  )
}

/** Figma "Total Impact" (completed event): volunteers marked attended and the hours they earned. */
function TotalImpact({ impact }: { impact: NonNullable<EventDetails["impact"]> }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-xl bg-muted p-3">
      <h3 id={id} className="flex items-center gap-2 text-header-sm">
        Total Impact <HeartHandshakeIcon aria-hidden className="size-5" />
      </h3>
      <dl className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1 rounded-lg border border-border bg-background p-3">
          <dt className="text-caption-md text-muted-foreground">Volunteers</dt>
          <dd className="text-header-lg">{impact.volunteers}</dd>
        </div>
        <div className="flex flex-col gap-1 rounded-lg border border-border bg-background p-3">
          <dt className="text-caption-md text-muted-foreground">Volunteer hours gained</dt>
          <dd className="text-header-lg">{formatHours(impact.hours)}</dd>
        </div>
      </dl>
    </section>
  )
}

/** On a phone, a long description shows two lines and a "Read more" toggle (Figma iPhone sheet). */
function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const long = text.length > READ_MORE_CHARS || text.includes("\n")

  return (
    <div className="flex flex-col items-start gap-1">
      <p
        id={id}
        className={cn(
          "text-body-md whitespace-pre-line text-muted-foreground",
          long && !expanded && "max-sm:line-clamp-2"
        )}
      >
        {text}
      </p>
      {long && (
        <Button
          variant="link"
          size="sm"
          className="px-0 sm:hidden"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Read less" : "Read more"}
          <ChevronDownIcon aria-hidden data-icon="inline-end" className={cn(expanded && "rotate-180")} />
        </Button>
      )}
    </div>
  )
}

// Figma "Event Details" row: an icon tile, the label (dropped on a phone) and the value.
function DetailRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4">
      <div
        aria-hidden
        className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-selected text-brand [&_svg]:size-5"
      >
        {icon}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:min-h-11">
        <p className="text-body-sm text-muted-foreground max-sm:sr-only">{label}</p>
        <div className="flex min-h-11 flex-wrap items-center text-body-md text-muted-foreground sm:min-h-0">{children}</div>
      </div>
    </div>
  )
}

const FEEDBACK_ICONS = { error: TriangleAlertIcon, info: InfoIcon }
const FEEDBACK_VARIANTS = { error: "destructive", info: "info" } as const

function FeedbackAlert({ feedback }: { feedback: Feedback }) {
  const Icon = FEEDBACK_ICONS[feedback.tone]
  return (
    <Alert
      // The surrounding live region announces it; no nested role="alert".
      role={undefined}
      variant={FEEDBACK_VARIANTS[feedback.tone]}
    >
      <Icon aria-hidden />
      <AlertDescription className="text-current">{feedback.message}</AlertDescription>
    </Alert>
  )
}
