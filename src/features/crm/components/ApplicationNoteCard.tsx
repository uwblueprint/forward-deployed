"use client"

import { useRouter } from "next/navigation"
import { useId, useState, useTransition } from "react"

import { DetailSection } from "@/components/common/data-display"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

import { saveApplicationNoteAction } from "../api/actions"
import { reviewErrorMessage } from "./errorMessages"

export type ApplicationNoteCardProps = {
  applicationId: string
  note: string | null
}

/**
 * The admin-only internal note, as a section of the application page. Render
 * it only for admins; the database hides notes from everyone else.
 */
export function ApplicationNoteCard({ applicationId, note }: ApplicationNoteCardProps) {
  const router = useRouter()
  const fieldId = useId()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  function save() {
    setError(null)
    startSaving(async () => {
      const result = await saveApplicationNoteAction(applicationId, draft)
      if (!result.ok) {
        setError(reviewErrorMessage(result.error))
        return
      }
      setEditing(false)
      startSaving(() => router.refresh())
    })
  }

  return (
    <DetailSection
      title="Internal note"
      description="Only admins see this. The volunteer and managers never do."
      action={
        !editing && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(note ?? "")
              setError(null)
              setEditing(true)
            }}
          >
            {note ? "Edit note" : "Add note"}
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <label htmlFor={fieldId} className="sr-only">
            Internal note
          </label>
          <Textarea
            id={fieldId}
            value={draft}
            maxLength={5000}
            placeholder="Type your note…"
            className="max-h-60 overflow-y-auto wrap-anywhere"
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
          />
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "Saving…" : "Save note"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">
          {note ?? <span className="text-muted-foreground">No note yet.</span>}
        </p>
      )}
    </DetailSection>
  )
}
