"use client"

import { useId, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowRightIcon,
  CalendarIcon,
  ChevronDownIcon,
  InfoIcon,
  MapPinIcon,
  PartyPopperIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

import { LocationPill, StatusChip } from "@/components/common/data-display"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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
import { validateCustomFieldAnswers } from "@/lib/customFieldAnswers"

import { cancelRegistrationAction, registerForEventAction } from "../api/actions"
import type { EventDetails, MyRegistration } from "../api/eventDetails"
import { deriveEventState } from "../utils/eventState"
import { formatEventDay } from "../utils/formatEvent"
import { formatCompactTimeRange } from "../utils/formatStaffEvent"
import { EventModalHeader } from "./EventModal"
import { isEventOver } from "../utils/volunteerEvents"
import { EventStatusChip, eventChip } from "./EventStatusChip"
import {
  GENERIC_ERROR,
  cancellationErrorMessage,
  ineligibleMessage,
  registrationErrorMessage,
} from "./registrationMessages"

type Feedback = { tone: "error" | "info"; message: string }

interface EventDetailProps extends EventDetails {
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

/** "Register for Event", or "View completed event" once it is over (Figma modal headings). */
export function eventModalTitle(over: boolean): string {
  return over ? "View completed event" : "Register for Event"
}

/**
 * Figma "Event-modal": step 1 shows the event, step 2 asks the organization's
 * registration questions (skipped when there are none), step 3 is the
 * registered state with "Your spot is secured!" and cancel. A completed event
 * reads "View completed event". Used both in the modal and on the standalone
 * /events/[id] page; on a phone the action bar stays at the bottom of the screen.
 */
export function EventDetail({
  event,
  questions,
  registration: initialRegistration,
  volunteerStatus,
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

  const [step, setStep] = useState<"details" | "questions">("details")
  const [values, setValues] = useState<QuestionValues>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [busy, setBusy] = useState<"register" | "cancel" | null>(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const cancelled = event.status === "cancelled"
  const over = isEventOver(event, now)
  const registered = registration?.status === "registered"
  const attended = registration?.attendance_status === "attended"
  // Re-registering keeps the original answers (registerForEvent never
  // rewrites them), so a returning volunteer skips the questions.
  const returning = registration?.status === "cancelled"
  const eligible = volunteerStatus === "approved"
  const state = deriveEventState(event, now).registration
  const canRegister = !cancelled && !over && !registered && eligible && state === "open"
  const chip = eventChip(event, now, { eligible, registered, attended, context: "detail" })
  const blockedReason = cancelled
    ? "This event was cancelled."
    : over || registered || state !== "open"
      ? null
      : ineligibleMessage(volunteerStatus)
  const Title = variant === "page" ? "h1" : "h2"

  async function submitRegistration() {
    const answers = returning ? {} : toCustomFieldAnswers(questions, values)
    const checked = validateCustomFieldAnswers(returning ? [] : questions, answers)
    if (!checked.ok) {
      setFieldErrors(checked.fieldErrors)
      setFeedback({ tone: "error", message: "Check your answers and try again." })
      return
    }

    setBusy("register")
    setFeedback(null)
    setFieldErrors({})
    try {
      const result = await registerForEventAction(event.id, answers)
      if (result.ok) {
        setRegistration({ id: result.data.id, status: "registered" })
        setStep("details")
        setValues({})
        toast.success("Submission success!", { description: `You're registered for ${event.title}.` })
        router.refresh()
        return
      }

      const { error } = result
      if (error.type === "validation") {
        // "answers" is the database's own check; its message isn't for users.
        const { answers: databaseCheck, ...perQuestion } = error.fieldErrors
        setFieldErrors(perQuestion)
        setFeedback({
          tone: "error",
          message:
            databaseCheck && Object.keys(perQuestion).length === 0
              ? "The registration questions changed. Refresh the page and try again."
              : registrationErrorMessage(error, volunteerStatus),
        })
        return
      }
      if (error.type === "already-registered" || error.type === "full" || error.type === "not-eligible") {
        router.refresh()
      }
      setFeedback({
        tone: error.type === "already-registered" ? "info" : "error",
        message: registrationErrorMessage(error, volunteerStatus),
      })
    } catch {
      setFeedback({ tone: "error", message: GENERIC_ERROR })
    } finally {
      setBusy(null)
    }
  }

  async function cancel() {
    if (!registration) return
    setConfirmingCancel(false)
    setBusy("cancel")
    setFeedback(null)
    try {
      const result = await cancelRegistrationAction(registration.id)
      if (result.ok) {
        setRegistration({ ...registration, status: "cancelled" })
        toast({ title: "Registration cancelled", description: `You gave up your spot at ${event.title}.` })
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
    if (step === "details" && questions.length > 0 && !returning) {
      setFeedback(null)
      setStep("questions")
      return
    }
    void submitRegistration()
  }

  const body = (
    <div className="grid min-h-full bg-linear-to-b from-selected to-canvas md:grid-cols-[2fr_3fr]">
      {/* In the phone sheet the close button floats at the top right, over this column. */}
      <section aria-labelledby={titleId} className={cn("flex flex-col gap-3 p-4 sm:p-6", variant === "modal" && "max-sm:pr-12")}>
        <Title id={titleId} className="text-header-lg">
          {event.title}
        </Title>
        {event.description && <Description text={event.description} />}
        {event.category && <StatusChip>{event.category}</StatusChip>}
      </section>

      <div className="px-4 pb-4 sm:p-6 md:pl-0">
        <section className="flex flex-col gap-5 rounded-2xl border border-border bg-background p-4 sm:p-6">
          {registered && !over && !cancelled && (
            <Alert variant="success" role={undefined}>
              <PartyPopperIcon aria-hidden />
              <AlertTitle>Your spot is secured!</AlertTitle>
            </Alert>
          )}
          {blockedReason && <FeedbackAlert feedback={{ tone: "info", message: blockedReason }} />}

          {step === "details" ? (
            <>
              <h3 className="text-header-sm">Event Details</h3>
              <DetailRow icon={<CalendarIcon />} label="Date">
                <span className="text-foreground">{formatEventDay(event)}</span>
                <span className="ml-3">{formatCompactTimeRange(event)}</span>
              </DetailRow>
              <DetailRow icon={<MapPinIcon />} label="Location">
                <LocationPill location={event.location} className="flex-1" />
              </DetailRow>
              {event.requirements && (
                <div className="flex flex-col gap-1">
                  <h4 className="text-body-md text-muted-foreground">Requirements</h4>
                  <p className="text-body-md whitespace-pre-line">{event.requirements}</p>
                </div>
              )}
            </>
          ) : (
            <form
              className="flex flex-col gap-5"
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                void submitRegistration()
              }}
            >
              <h3 className="text-header-sm">Registration</h3>
              <CustomFieldQuestions
                questions={questions}
                values={values}
                errors={fieldErrors}
                disabled={busy !== null}
                onChange={(id, value) => setValues((current) => ({ ...current, [id]: value }))}
              />
            </form>
          )}

          {/* Always mounted so screen readers announce each new message. */}
          <div aria-live="polite" aria-atomic="true" className="empty:hidden">
            {feedback && <FeedbackAlert feedback={feedback} />}
          </div>
        </section>
      </div>
    </div>
  )

  // Phone: the chip and the button share the bar half and half (Figma iPhone sheet).
  const actions = (
    <>
      <EventStatusChip chip={chip} size="lg" className="justify-center max-sm:flex-1" />
      {cancelled ? null : over ? (
        <Button size="lg" disabled className="max-sm:flex-1">
          This event is completed
        </Button>
      ) : registered ? (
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
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>Cancel your registration?</DialogTitle>
                <DialogDescription>
                  You&apos;ll give up your spot at {event.title}. If spots are still open, you can register again
                  later.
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
          <Button size="lg" className="max-sm:flex-1" disabled={!canRegister || busy !== null} onClick={onRegisterClick}>
            {busy === "register"
              ? "Registering…"
              : state !== "open"
                ? CLOSED_LABELS[state]
                : step === "questions"
                  ? "Submit"
                  : "Register"}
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
        <ModalFooter className="flex-row flex-wrap items-center">{actions}</ModalFooter>
      </>
    )
  }

  return (
    <div className={cn("flex flex-col", className)}>
      {body}
      <footer className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background p-4">
        {actions}
      </footer>
    </div>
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
