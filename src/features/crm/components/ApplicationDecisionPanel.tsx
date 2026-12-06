"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import type { Enums } from "@/lib/supabase/database.types"

import { ApplicationDecisionDialog, type DecisionMode } from "./ApplicationDecisionDialog"

type Status = Enums<"volunteer_status">

export type ApplicationDecisionPanelProps = {
  applicationId: string
  applicantName: string
  status: Status
  applicantMessage: string | null
  /** Admins can write an internal note with the decision. */
  canWriteNote: boolean
  hasNote: boolean
  /** Another application still waiting. After a first decision the reviewer is taken there. */
  nextApplicationId?: string | null
}

// Figma "Volunteer CRM" accept and reject buttons: tinted, not solid, so two
// opposite decisions sit side by side without one shouting.
const APPROVE_CLASS = "border-success-border/40 bg-success-muted text-success hover:bg-success-muted/70 hover:text-success"
const REJECT_CLASS =
  "border-destructive/30 bg-destructive-muted text-destructive hover:bg-destructive-muted/70 hover:text-destructive"

/**
 * Approve, reject, change a decision, or fix a rejection's message. Each
 * opens a confirmation dialog. A decision only applies if the application
 * still has the status shown here, so two reviewers can't overwrite each
 * other without seeing it.
 */
export function ApplicationDecisionPanel({
  applicationId,
  applicantName,
  status,
  applicantMessage,
  canWriteNote,
  hasNote,
  nextApplicationId = null,
}: ApplicationDecisionPanelProps) {
  const [mode, setMode] = useState<DecisionMode | null>(null)

  return (
    <div className="flex flex-wrap gap-2">
      {status === "pending" && (
        <>
          <Button variant="outline" className={APPROVE_CLASS} onClick={() => setMode("approved")}>
            Approve
          </Button>
          <Button variant="outline" className={REJECT_CLASS} onClick={() => setMode("rejected")}>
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
          status={status}
          applicantMessage={applicantMessage}
          canWriteNote={canWriteNote && mode !== "message"}
          hasNote={hasNote}
          nextApplicationId={nextApplicationId}
          onClose={() => setMode(null)}
        />
      )}
    </div>
  )
}
