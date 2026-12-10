"use client"

import { useRouter } from "next/navigation"
import { useId, useState, useTransition } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogDescription,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import type { Enums } from "@/lib/supabase/database.types"

import { approveOrRejectApplicationAction, editApplicantMessageAction } from "../api/actions"
import { showAcceptedToast, showRejectedToast } from "./decisionToasts"
import { reviewErrorMessage } from "./errorMessages"
import { MESSAGE_LIMIT, RejectionMessageField, rejectionMessage } from "./RejectionMessageField"

/** Accept, reject, or edit the message on an existing rejection. */
export type DecisionMode = "approved" | "rejected" | "message"

export type ApplicationDecisionDialogProps = {
  mode: DecisionMode
  applicationId: string
  applicantName: string
  /** Whose application it is, for the "view profile" link after accepting. */
  volunteerId: string
  status: Enums<"volunteer_status">
  applicantMessage: string | null
  /** The organization's default rejection message, shown in the reject dialog. */
  defaultMessage?: string | null
  /** Admins can write an internal note with the decision. */
  canWriteNote: boolean
  hasNote: boolean
  /** Another application still waiting. After a first decision the reviewer is taken there. */
  nextApplicationId?: string | null
  onClose: () => void
}

const NOTE_LIMIT = 5000
// Long text scrolls inside the box instead of pushing the buttons off screen.
const TEXTAREA_CLASS = "max-h-40 overflow-y-auto wrap-anywhere"

function copy(mode: DecisionMode, name: string, seen: Enums<"volunteer_status">) {
  switch (mode) {
    case "approved":
      return {
        title: `Accept ${name}?`,
        // Figma's accept dialog has no body; changing a decision says what it replaces.
        description: seen === "rejected" ? "This replaces the rejection." : null,
        confirm: "Accept application",
      }
    case "rejected":
      return {
        title: `Reject ${name}?`,
        description: seen === "approved" ? "This replaces the acceptance." : null,
        confirm: "Reject application",
      }
    case "message":
      return {
        title: "Edit the rejection message",
        description: "The applicant sees the new message right away. The decision stays the same.",
        confirm: "Save message",
      }
  }
}

/**
 * Confirms one decision, or an edit to a rejection's message (Figma "Volunteer
 * CRM" accept and reject dialogs). The decision only applies if the
 * application still has the status the reviewer saw when the dialog opened,
 * so two reviewers can't overwrite each other unseen.
 */
export function ApplicationDecisionDialog({
  mode,
  applicationId,
  applicantName,
  volunteerId,
  status,
  applicantMessage,
  defaultMessage = null,
  canWriteNote,
  hasNote,
  nextApplicationId = null,
  onClose,
}: ApplicationDecisionDialogProps) {
  const router = useRouter()
  const messageId = useId()
  const noteId = useId()
  const [custom, setCustom] = useState(false)
  const [message, setMessage] = useState(mode === "message" ? (applicantMessage ?? "") : "")
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  // The status the reviewer saw when they opened the dialog. The page can
  // refresh behind it, and a decision must never go out against a status
  // they haven't seen.
  const [seenStatus] = useState(status)
  // Set once someone else changed the application: this dialog can only be closed.
  const [conflict, setConflict] = useState(false)
  const { title, description, confirm } = copy(mode, applicantName, seenStatus)

  function submit() {
    setError(null)
    startSaving(async () => {
      const result =
        mode === "message"
          ? await editApplicantMessageAction(applicationId, message.trim())
          : await approveOrRejectApplicationAction(
              applicationId,
              mode,
              mode === "rejected" ? rejectionMessage(custom, message) : undefined,
              {
                expectedStatus: seenStatus,
                note: canWriteNote && note.trim() ? note : undefined,
              }
            )

      if (!result.ok) {
        setError(reviewErrorMessage(result.error))
        // Someone else got there first: load what they did behind the dialog.
        if (result.error.type === "already-decided" || result.error.type === "not-latest") {
          setConflict(true)
          startSaving(() => router.refresh())
        }
        return
      }
      onClose()
      if (mode === "approved") showAcceptedToast([volunteerId])
      else if (mode === "rejected") showRejectedToast(1)
      else toast.success("Message saved")
      // Working through the queue: a first decision moves on to whoever is
      // waiting next (Figma "Volunteer CRM"). Changing an earlier decision or
      // editing a message stays put, since that is a correction, not triage.
      const moveOn = mode !== "message" && seenStatus === "pending" && nextApplicationId
      startSaving(() => (moveOn ? router.push(`/admin/applications/${nextApplicationId}`) : router.refresh()))
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <ModalContent size="compact">
        <form
          className="flex min-h-0 min-w-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <ModalHeader showCloseButton={false}>
            <ModalTitle>{title}</ModalTitle>
          </ModalHeader>

          {(description || mode !== "approved" || canWriteNote || error) && (
            <ModalBody className="flex flex-col gap-4">
              {description && <DialogDescription>{description}</DialogDescription>}

              {mode === "rejected" && (
                <RejectionMessageField
                  custom={custom}
                  onCustomChange={setCustom}
                  message={message}
                  onMessageChange={setMessage}
                  defaultMessage={defaultMessage}
                  disabled={saving || conflict}
                />
              )}

              {mode === "message" && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={messageId}>Message to applicant</Label>
                  <Textarea
                    id={messageId}
                    value={message}
                    maxLength={MESSAGE_LIMIT}
                    className={TEXTAREA_CLASS}
                    onChange={(e) => setMessage(e.target.value)}
                    aria-describedby={`${messageId}-hint`}
                  />
                  <p id={`${messageId}-hint`} className="text-caption-sm text-muted-foreground">
                    Leave it blank to use your organization&apos;s default message.
                  </p>
                </div>
              )}

              {canWriteNote && (
                <div className="flex flex-col gap-2">
                  <Label htmlFor={noteId}>Internal note</Label>
                  <Textarea
                    id={noteId}
                    value={note}
                    maxLength={NOTE_LIMIT}
                    className={TEXTAREA_CLASS}
                    onChange={(e) => setNote(e.target.value)}
                    aria-describedby={`${noteId}-hint`}
                  />
                  <p id={`${noteId}-hint`} className="text-caption-sm text-muted-foreground">
                    Optional. Only admins see it{hasNote ? "; it replaces the current note" : ""}.
                  </p>
                </div>
              )}

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </ModalBody>
          )}

          <ModalFooter>
            <DialogClose render={<Button variant="outline" type="button" disabled={saving} />}>
              {conflict ? "Close" : "Cancel"}
            </DialogClose>
            <Button
              type="submit"
              variant={mode === "approved" ? "success" : mode === "rejected" ? "destructive" : "default"}
              disabled={saving || conflict}
            >
              {saving ? "Saving…" : confirm}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Dialog>
  )
}
