"use client"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"

import type { EventRegistration } from "../api/eventRegistrations"
import type { ReviewDecision } from "../api/registrationReview"
import { RegistrationSummary } from "./RegistrationDetailsDialog"

export type ReviewRegistrationDialogProps = {
  registration: EventRegistration
  requiresApproval: boolean
  /** Their role's name; undefined when the event has no roles. */
  roleName?: string | null
  /** False while the event can't take anyone (not published): Accept is left out. */
  canAccept: boolean
  busy: boolean
  /** Why the last Accept or Reject didn't go through. */
  error: string | null
  onDecision: (decision: ReviewDecision) => void
  onClose: () => void
}

/**
 * Figma "Review registration" (`1598:13889`), opened from a Pending Review row:
 * the same summary as Registration details, with Reject and Accept. A
 * rejected sign-up (shown through Filters) only reads.
 */
export function ReviewRegistrationDialog({
  registration,
  requiresApproval,
  roleName,
  canAccept,
  busy,
  error,
  onDecision,
  onClose,
}: ReviewRegistrationDialogProps) {
  const waiting = registration.status === "pending"

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <ModalContent className="sm:max-w-150">
        <ModalHeader>
          <ModalTitle>Review registration</ModalTitle>
        </ModalHeader>
        <ModalBody className="flex flex-col gap-6">
          <RegistrationSummary
            registration={registration}
            requiresApproval={requiresApproval}
            roleName={roleName}
            idPrefix="review-registration"
          />
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </ModalBody>
        <ModalFooter>
          {waiting ? (
            <>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => onDecision("reject")}>
                Reject
              </Button>
              {canAccept && (
                <Button type="button" disabled={busy} onClick={() => onDecision("accept")}>
                  {busy ? "Saving…" : "Accept"}
                </Button>
              )}
            </>
          ) : (
            <DialogClose render={<Button type="button" variant="outline" />}>Close</DialogClose>
          )}
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}
