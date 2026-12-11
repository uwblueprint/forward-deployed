"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"

import { ApplicationDecisionDialog, type ApplicationDecisionDialogProps, type DecisionMode } from "./ApplicationDecisionDialog"

export type ApplicationDecisionPanelProps = Omit<ApplicationDecisionDialogProps, "mode" | "onClose">

/**
 * Accept, reject, change a decision, or fix a rejection's message. Each
 * opens a confirmation dialog. A decision only applies if the application
 * still has the status shown here, so two reviewers can't overwrite each
 * other without seeing it.
 */
export function ApplicationDecisionPanel(props: ApplicationDecisionPanelProps) {
  const { status, canWriteNote } = props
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
          {...props}
          mode={mode}
          canWriteNote={canWriteNote && mode !== "message"}
          onClose={() => setMode(null)}
        />
      )}
    </div>
  )
}
