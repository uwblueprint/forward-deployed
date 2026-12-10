"use client"

import { CheckIcon, XIcon } from "lucide-react"

import { StatusChip, type StatusTone } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"
import { fullName } from "@/lib/format"

import type { EventRegistration } from "../api/eventRegistrations"
import { formatLongDate } from "../utils/formatStaffEvent"
import { registrationAnswers } from "../utils/registrationAnswers"
import { registrationStatusLabel } from "../utils/rosterCsv"

const STATUS_CHIP: Record<string, { tone: StatusTone; icon?: typeof CheckIcon }> = {
  Registered: { tone: "success" },
  Attended: { tone: "success", icon: CheckIcon },
  "No Show": { tone: "danger", icon: XIcon },
  Cancelled: { tone: "neutral" },
  "Pending review": { tone: "warning" },
  Rejected: { tone: "neutral" },
}

/** A sign-up's state as a chip: Registered, Attended, No Show, Cancelled, Pending review or Rejected. */
export function RegistrationStatusChip({ registration }: { registration: Pick<EventRegistration, "status" | "attendance_status"> }) {
  const label = registrationStatusLabel(registration)
  return (
    <StatusChip tone={STATUS_CHIP[label].tone} icon={STATUS_CHIP[label].icon}>
      {label}
    </StatusChip>
  )
}

export type RegistrationDetailsDialogProps = {
  registration: EventRegistration
  onClose: () => void
}

/**
 * Figma "Registration details" (`1598:13732`), opened from a roster row: who
 * signed up, when, and their answers to the sign-up questions as they were
 * asked.
 */
export function RegistrationDetailsDialog({ registration, onClose }: RegistrationDetailsDialogProps) {
  const name = fullName(registration.volunteer?.user) || "Unnamed volunteer"
  const email = registration.volunteer?.user?.email
  const answers = registrationAnswers(registration)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <ModalContent className="sm:max-w-150">
        <ModalHeader>
          <ModalTitle>Registration details</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-6">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-secondary p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-header-md wrap-anywhere">{name}</h3>
              <RegistrationStatusChip registration={registration} />
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-body-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="wrap-anywhere">{email ?? "—"}</dd>
              <dt className="text-muted-foreground">Date applied</dt>
              <dd>{formatLongDate(registration.created_at)}</dd>
            </dl>
          </div>

          <section aria-labelledby="registration-responses" className="flex flex-col gap-3">
            <h3 id="registration-responses" className="text-header-sm">
              Registration responses
            </h3>
            {answers.length === 0 ? (
              <p className="text-body-sm text-muted-foreground">No sign-up questions were asked.</p>
            ) : (
              <dl className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background">
                {answers.map((answer) => (
                  <div key={answer.questionId} className="flex flex-col gap-1 p-4">
                    <dt className="text-body-sm font-medium">{answer.question}</dt>
                    <dd
                      className={
                        answer.answer === null
                          ? "text-body-sm text-muted-foreground"
                          : "text-body-sm wrap-anywhere whitespace-pre-wrap"
                      }
                    >
                      {answer.answer ?? "No answer"}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </ModalBody>
        <ModalFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}
