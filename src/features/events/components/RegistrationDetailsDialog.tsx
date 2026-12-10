"use client"

import { CheckIcon, ClockIcon, DownloadIcon, XIcon } from "lucide-react"

import { StatusChip, type StatusTone } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import { fullName } from "@/lib/format"

import type { EventRegistration } from "../api/eventRegistrations"
import { formatLongDate } from "../utils/formatStaffEvent"
import { registrationAnswers } from "../utils/registrationAnswers"
import { registrationStatusLabel, type RegistrationStatusLabel } from "../utils/rosterCsv"
import { registrationFileHref } from "../utils/staffEventLinks"

const STATUS_CHIP: Record<RegistrationStatusLabel, { tone: StatusTone; icon?: typeof CheckIcon; text?: string }> = {
  Registered: { tone: "success" },
  Attended: { tone: "success", icon: CheckIcon },
  "No Show": { tone: "danger", icon: XIcon },
  Cancelled: { tone: "neutral" },
  "Pending review": { tone: "warning", icon: ClockIcon },
  // Figma `1609:17007` (Review registration): "On waitlist", info.
  Waitlist: { tone: "info", icon: ClockIcon, text: "On waitlist" },
  Rejected: { tone: "neutral" },
}

export type RegistrationStatusChipProps = {
  registration: Pick<EventRegistration, "status" | "attendance_status">
  /** Whether the event requires approval: names a waiting sign-up "Pending review" rather than "On waitlist". */
  requiresApproval?: boolean
}

/** A sign-up's state as a chip: Registered, Attended, No Show, Cancelled, Pending review, On waitlist or Rejected. */
export function RegistrationStatusChip({ registration, requiresApproval = true }: RegistrationStatusChipProps) {
  const label = registrationStatusLabel(registration, { requiresApproval })
  const { tone, icon, text } = STATUS_CHIP[label]
  return (
    <StatusChip tone={tone} icon={icon}>
      {text ?? label}
    </StatusChip>
  )
}

export const nameOfRegistration = (registration: EventRegistration) =>
  fullName(registration.volunteer?.user) || "Unnamed volunteer"

export type RegistrationSummaryProps = {
  registration: EventRegistration
  requiresApproval?: boolean
  /** The name of the role they signed up for, when the event has roles. */
  roleName?: string | null
  /** Ids for the headings, so two dialogs never share one. */
  idPrefix?: string
}

/**
 * Who signed up, when, for which role, and their answers as they were asked
 * (Figma "Registration response row" `1599:6365`). A file answer opens
 * through the staff file link, which checks access and hands out a fresh
 * short-lived download.
 */
export function RegistrationSummary({
  registration,
  requiresApproval = true,
  roleName,
  idPrefix = "registration",
}: RegistrationSummaryProps) {
  const name = nameOfRegistration(registration)
  const email = registration.volunteer?.user?.email
  const answers = registrationAnswers(registration)
  const responsesId = `${idPrefix}-responses`

  return (
    <>
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-secondary p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-header-md wrap-anywhere">{name}</h3>
          <RegistrationStatusChip registration={registration} requiresApproval={requiresApproval} />
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-body-sm">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="wrap-anywhere">{email ?? "—"}</dd>
          <dt className="text-muted-foreground">Date applied</dt>
          <dd>{formatLongDate(registration.created_at)}</dd>
          {roleName !== undefined && (
            <>
              <dt className="text-muted-foreground">Role</dt>
              <dd className="wrap-anywhere">{roleName ?? "No role"}</dd>
            </>
          )}
        </dl>
      </div>

      <section aria-labelledby={responsesId} className="flex flex-col gap-3">
        <h3 id={responsesId} className="text-header-sm">
          Registration responses
        </h3>
        {answers.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">No sign-up questions were asked.</p>
        ) : (
          <dl className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background">
            {answers.map((answer) => (
              <div key={answer.questionId} className="flex flex-col gap-1 p-4">
                <dt className="text-body-sm font-medium">{answer.question}</dt>
                {answer.isFile ? (
                  <dd>
                    <a
                      href={registrationFileHref(registration.event_id, registration.id, answer.questionId)}
                      aria-label={`Download ${answer.answer} for "${answer.question}"`}
                      className="inline-flex items-center gap-1.5 rounded-sm text-body-sm text-info underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <DownloadIcon aria-hidden className="size-4" />
                      Download {answer.answer}
                    </a>
                  </dd>
                ) : (
                  <dd
                    className={
                      answer.answer === null
                        ? "text-body-sm text-muted-foreground"
                        : "text-body-sm wrap-anywhere whitespace-pre-wrap"
                    }
                  >
                    {answer.answer ?? "No answer"}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
      </section>
    </>
  )
}

export type RegistrationDetailsDialogProps = {
  registration: EventRegistration
  onClose: () => void
  requiresApproval?: boolean
  roleName?: string | null
}

/**
 * Figma "Registration details" (`1598:13732`), opened from a roster row: who
 * signed up, when, and their answers to the sign-up questions as they were
 * asked.
 */
export function RegistrationDetailsDialog({
  registration,
  onClose,
  requiresApproval,
  roleName,
}: RegistrationDetailsDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-150">
        <ModalHeader>
          <ModalTitle>Registration details</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-6">
          <RegistrationSummary
            registration={registration}
            requiresApproval={requiresApproval}
            roleName={roleName}
            idPrefix="registration-details"
          />
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}
