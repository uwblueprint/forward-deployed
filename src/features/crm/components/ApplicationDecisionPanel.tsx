"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import type { Enums } from "@/lib/supabase/database.types"

import { ApplicationDecisionDialog, type DecisionMode } from "./ApplicationDecisionDialog"

type Status = Enums<"volunteer_status">

export type ApplicationDecisionPanelProps = {
  applicationId: string
  applicantName: string
  volunteerId: string
  status: Status
  applicantMessage: string | null
  /** The organization's default rejection message, shown in the reject dialog. */
  defaultMessage?: string | null
  /** Admins can write an internal note with the decision. */
  canWriteNote: boolean
  hasNote: boolean
  /** Another application still waiting. After a first decision the reviewer is taken there. */
  nextApplicationId?: string | null
}

/**
 * Accept, reject, change a decision, or fix a rejection's message. Each
 * opens a confirmation dialog. A decision only applies if the application
 * still has the status shown here, so two reviewers can't overwrite each
 * other without seeing it.
 */
export function ApplicationDecisionPanel({
  applicationId,
  applicantName,
  volunteerId,
  status,
  applicantMessage,
  defaultMessage = null,
  canWriteNote,
  hasNote,
  nextApplicationId = null,
}: ApplicationDecisionPanelProps) {
  const [mode, setMode] = useState<DecisionMode | null>(null)

  return (
    <div className="flex flex-wrap gap-2">
      {/* Figma "Application Management": solid green Accept and red Reject beside the name. */}
      {status === "pending" && (
        <>
          <Button variant="success" onClick={() => setMode("approved")}>
            Accept
          </Button>
          <Button variant="destructive" onClick={() => setMode("rejected")}>
            Reject
          </Button>
        </>
      )}
      {status === "approved" && (
        <Button variant="outline" onClick={() => setMode("rejected")}>
          Change to rejected
        </Button>
      )}
      {status === "rejected" && (
        <>
          <Button variant="outline" onClick={() => setMode("approved")}>
            Change to approved
          </Button>
          <Button variant="outline" onClick={() => setMode("message")}>
            Edit message
          </Button>
        </>
      )}

      {mode && (
        <ApplicationDecisionDialog
          key={mode}
          mode={mode}
          applicationId={applicationId}
          applicantName={applicantName}
          volunteerId={volunteerId}
          status={status}
          applicantMessage={applicantMessage}
          defaultMessage={defaultMessage}
          canWriteNote={canWriteNote && mode !== "message"}
          hasNote={hasNote}
          nextApplicationId={nextApplicationId}
          onClose={() => setMode(null)}
        />
      )}
    </div>
  )
}
