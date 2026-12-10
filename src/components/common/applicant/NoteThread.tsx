"use client"

import { useId, useState, useTransition } from "react"
import { Trash2Icon } from "lucide-react"

import { DetailSection, InitialsAvatar } from "@/components/common/data-display"
import { Button } from "@/components/ui/button"
import { DISPLAY_TIME_ZONE } from "@/lib/format"

/** One note in a thread. */
export type NoteThreadEntry = {
  id: string
  body: string
  createdAt: string
  /** Null when the author's account is gone. */
  authorName: string | null
  /** The viewer wrote it, so they can delete it. */
  isOwn: boolean
  /** The single note from before the thread: shown, never deleted here. */
  legacy?: boolean
}

/** What adding or deleting reports back: a feature's typed result. */
export type NoteActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { type: string; fieldErrors?: Record<string, string[]> } }

export type NoteThreadProps = {
  entries: NoteThreadEntry[]
  onAdd: (body: string) => Promise<NoteActionResult<NoteThreadEntry>>
  onDelete: (id: string) => Promise<NoteActionResult<{ id: string }>>
  className?: string
}

const NOTE_MAX = 5000

const timeFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: DISPLAY_TIME_ZONE,
})

/** "Nov 4, 2026, 3:40 pm": Figma's "Nov 4, 3:40 pm" with the year, since a thread outlives one. */
function formatNoteTime(iso: string): string {
  return timeFormat
    .formatToParts(new Date(iso))
    .map((part) => (part.type === "dayPeriod" ? part.value.toLowerCase() : part.value))
    .join("")
}

function problem(error: { type: string; fieldErrors?: Record<string, string[]> }, doing: "add" | "delete"): string {
  if (error.type === "validation") return error.fieldErrors?.body?.[0] ?? "Check the note and try again."
  if (error.type === "unauthenticated") return "Your session ended. Sign in again."
  if (error.type === "not-allowed") return "Only admins can write internal notes, and never on their own application."
  if (error.type === "not-found") return doing === "delete" ? "That note was already deleted." : "This application is gone."
  return doing === "add" ? "Couldn't add the note. Try again." : "Couldn't delete the note. Try again."
}

/**
 * Figma "Internal notes" (Volunteer CRM > Other > Iterations): a "Type your
 * note..." box with "Add note", then the notes newest first, each with its
 * author's initials, name and time. Admins only; the caller renders it only
 * for them. Authors can delete their own notes; nobody edits one.
 */
export function NoteThread({ entries, onAdd, onDelete, className }: NoteThreadProps) {
  const fieldId = useId()
  const [list, setList] = useState(entries)
  // A fresh list from the server (after a decision saves a note, say) replaces ours.
  const [seen, setSeen] = useState(entries)
  if (entries !== seen) {
    setSeen(entries)
    setList(entries)
  }
  const [draft, setDraft] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState("")
  const [pending, startTransition] = useTransition()

  function add() {
    if (!draft.trim()) {
      setError("Write a note first")
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await onAdd(draft)
      if (!result.ok) {
        setError(problem(result.error, "add"))
        return
      }
      setList((current) => [result.data, ...current])
      setDraft("")
      setAnnouncement("Note added")
    })
  }

  function remove(id: string) {
    setError(null)
    startTransition(async () => {
      const result = await onDelete(id)
      if (!result.ok && result.error.type !== "not-found") {
        setError(problem(result.error, "delete"))
        return
      }
      setList((current) => current.filter((entry) => entry.id !== id))
      setConfirming(null)
      setAnnouncement("Note deleted")
    })
  }

  return (
    <DetailSection title="Internal notes" description="Only admins see these." className={className}>
      <form
        className="flex flex-col gap-2 rounded-xl border border-border-default bg-background p-3 focus-within:border-ring"
        onSubmit={(event) => {
          event.preventDefault()
          add()
        }}
      >
        <label htmlFor={fieldId} className="sr-only">
          New internal note
        </label>
        <textarea
          id={fieldId}
          value={draft}
          maxLength={NOTE_MAX}
          rows={2}
          placeholder="Type your note..."
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : undefined}
          className="field-sizing-content max-h-60 min-h-10 w-full resize-none bg-transparent text-body-sm wrap-anywhere outline-none placeholder:text-tertiary-foreground"
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Add note"}
          </Button>
        </div>
      </form>
      {error && (
        <p id={`${fieldId}-error`} role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {list.length === 0 ? (
        <p className="text-body-sm text-muted-foreground">No notes yet.</p>
      ) : (
        <ol className="flex flex-col" aria-label="Internal notes, newest first">
          {list.map((entry, index) => {
            const author = entry.authorName ?? "Former member"
            const time = formatNoteTime(entry.createdAt)
            return (
              <li key={entry.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <InitialsAvatar name={author} size="sm" />
                  {/* Joins each note to the next, as drawn. */}
                  {index < list.length - 1 && <span aria-hidden className="w-px flex-1 bg-border-default" />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1 pb-4">
                  <div className="flex min-h-6 flex-wrap items-center gap-x-2">
                    <span className="text-caption-md text-muted-foreground">{author}</span>
                    <time dateTime={entry.createdAt} className="text-caption-md text-tertiary-foreground">
                      {time}
                    </time>
                    {entry.isOwn && !entry.legacy && confirming !== entry.id && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="ml-auto text-muted-foreground"
                        aria-label={`Delete your note from ${time}`}
                        disabled={pending}
                        onClick={() => setConfirming(entry.id)}
                      >
                        <Trash2Icon />
                      </Button>
                    )}
                  </div>
                  <p className="text-body-sm wrap-anywhere whitespace-pre-wrap">{entry.body}</p>
                  {confirming === entry.id && (
                    <div role="group" aria-label="Delete this note?" className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-body-sm">Delete this note?</span>
                      <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={() => remove(entry.id)}>
                        Delete
                      </Button>
                      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(null)}>
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </DetailSection>
  )
}
