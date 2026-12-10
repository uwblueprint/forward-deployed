"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, ModalBody, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/dialog"

import { decideApplicationsAction } from "../api/actions"
import type { ApplicationDecision } from "../api/applicationDecisions"
import type { ApplicationSummary } from "../api/applicationReview"
import { showAcceptedToast, showRejectedToast } from "./decisionToasts"
import { reviewErrorMessage } from "./errorMessages"
import { applicantName } from "./format"
import { RejectionMessageField, rejectionMessage } from "./RejectionMessageField"

export type BulkDecisionDialogProps = {
  decision: ApplicationDecision
  /** The applications to decide, each with the status the reviewer saw. */
  applications: ApplicationSummary[]
  /** The organization's default rejection message, shown in the reject dialog. */
  defaultMessage: string | null
  /** Called once at least one application was decided, e.g. to clear the selection. */
  onDecided: () => void
  onClose: () => void
}

type Failure = { id: string; name: string; reason: string }

function copy(decision: ApplicationDecision, count: number) {
  const one = count === 1
  return decision === "approved"
    ? { title: one ? "Accept volunteer" : "Accept volunteers", confirm: one ? "Accept application" : "Accept applications" }
    : { title: one ? "Reject volunteer" : "Reject volunteers", confirm: one ? "Reject 1 volunteer" : `Reject ${count} volunteers` }
}

/**
 * Figma "Managing Apps" Accept / Reject dialogs for the ticked applications.
 * Each one is decided against the status the reviewer saw, so one changed by
 * someone else meanwhile is left alone and listed here with the reason.
 */
export function BulkDecisionDialog({ decision, applications, defaultMessage, onDecided, onClose }: BulkDecisionDialogProps) {
  const router = useRouter()
  const [custom, setCustom] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [failures, setFailures] = useState<Failure[] | null>(null)
  const [saving, startSaving] = useTransition()
  // The rows as they were when the dialog opened; the list can refresh behind it.
  const [items] = useState(applications)
  const { title, confirm } = copy(decision, items.length)
  const done = failures !== null
  const accepting = decision === "approved"

  function submit() {
    setError(null)
    startSaving(async () => {
      const result = await decideApplicationsAction(
        items.map((application) => ({ applicationId: application.id, expectedStatus: application.status })),
        decision,
        accepting ? undefined : rejectionMessage(custom, message)
      )
      if (!result.ok) {
        setError(reviewErrorMessage(result.error))
        return
      }

      const byId = new Map(items.map((application) => [application.id, application]))
      const decided = result.data.outcomes.flatMap((outcome) => (outcome.ok ? [byId.get(outcome.applicationId)!] : []))
      const failed = result.data.outcomes.flatMap((outcome) =>
        outcome.ok
          ? []
          : [
              {
                id: outcome.applicationId,
                name: applicantName(byId.get(outcome.applicationId)!),
                reason: reviewErrorMessage(outcome.error),
              },
            ]
      )

      if (decided.length > 0) {
        if (accepting) showAcceptedToast(decided.map((application) => application.volunteerId))
        else showRejectedToast(decided.length)
        onDecided()
        startSaving(() => router.refresh())
      }
      if (failed.length === 0) onClose()
      else setFailures(failed)
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <ModalContent size="compact">
        <ModalHeader showCloseButton={false}>
          <ModalTitle>{title}</ModalTitle>
        </ModalHeader>

        {(!accepting || error || done) && (
          <ModalBody className="flex flex-col gap-4">
            {!accepting && !done && (
              <RejectionMessageField
                custom={custom}
                onCustomChange={setCustom}
                message={message}
                onMessageChange={setMessage}
                defaultMessage={defaultMessage}
                disabled={saving}
              />
            )}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {failures && (
              <Alert variant="destructive">
                <AlertTitle>
                  {accepting ? "Couldn't accept" : "Couldn't reject"} {failures.length} of {items.length}
                </AlertTitle>
                <AlertDescription>
                  <ul className="flex flex-col gap-1">
                    {failures.map((failure) => (
                      <li key={failure.id}>
                        {failure.name}: {failure.reason}
                      </li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </ModalBody>
        )}

        <ModalFooter>
          <DialogClose render={<Button variant="outline" type="button" disabled={saving} />}>
            {done ? "Close" : "Cancel"}
          </DialogClose>
          {!done && (
            <Button variant={accepting ? "success" : "destructive"} disabled={saving} onClick={submit}>
              {saving ? "Saving…" : confirm}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Dialog>
  )
}
