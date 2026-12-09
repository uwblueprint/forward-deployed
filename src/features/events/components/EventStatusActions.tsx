"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Event } from "@/lib/adapters/types"

import { changeEventStatusAction } from "../api/actions"
import { EVENT_TRANSITIONS, transitionBlocker, type EventStatus } from "../utils/eventState"
import { eventStatusErrorMessage } from "./eventErrorMessages"

export type EventStatusActionsProps = {
  event: Event
  /** The time the page was rendered, so the server and the browser offer the same actions. */
  now: number
}

type Copy = { button: string; title: string; description: string; confirm: string; destructive?: boolean }

const COPY: Record<EventStatus, Copy> = {
  published: {
    button: "Publish",
    title: "Publish this event?",
    description: "Approved volunteers will see it and can sign up.",
    confirm: "Publish",
  },
  completed: {
    button: "Mark completed",
    title: "Mark this event completed?",
    description: "It counts in reports once completed, and you can still record attendance afterwards. This can't be undone.",
    confirm: "Mark completed",
  },
  draft: {
    button: "Move to draft",
    title: "Move this event back to draft?",
    description: "Volunteers won't see it until you publish it again.",
    confirm: "Move to draft",
  },
  cancelled: {
    button: "Cancel event",
    title: "Cancel this event?",
    description: "Anyone who signed up will see it as cancelled. This can't be undone.",
    confirm: "Cancel event",
    destructive: true,
  },
}

// Left to right: the way forward first, the destructive one last.
const ORDER: EventStatus[] = ["published", "completed", "draft", "cancelled"]

/**
 * The status changes this event allows right now, each behind a confirmation.
 * The server applies the same rules, and refuses if the status changed since
 * the page loaded.
 */
export function EventStatusActions({ event, now }: EventStatusActionsProps) {
  const router = useRouter()
  const [target, setTarget] = useState<EventStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  const allowed = ORDER.filter((status) => EVENT_TRANSITIONS[event.status].includes(status))
  const offered = allowed.filter((status) => !transitionBlocker(event, status, now))
  if (offered.length === 0) return null

  function close() {
    setTarget(null)
    setError(null)
  }

  function confirm(status: EventStatus) {
    setError(null)
    startSaving(async () => {
      const result = await changeEventStatusAction(event.id, status)
      if (!result.ok) {
        setError(eventStatusErrorMessage(result.error))
        // Load what the event looks like now behind the dialog.
        if (result.error.type === "conflict" || result.error.type === "invalid-transition") router.refresh()
        return
      }
      close()
      router.refresh()
    })
  }

  const copy = target ? COPY[target] : null

  return (
    <>
      {offered.map((status) => (
        <Button
          key={status}
          type="button"
          variant={status === "published" || status === "completed" ? "default" : "outline"}
          onClick={() => setTarget(status)}
        >
          {COPY[status].button}
        </Button>
      ))}

      {target && copy && (
        <Dialog open onOpenChange={(open) => !open && !saving && close()}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.description}</DialogDescription>
            </DialogHeader>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <DialogFooter>
              <DialogClose render={<Button variant="outline" type="button" disabled={saving} />}>
                {error ? "Close" : "Keep as is"}
              </DialogClose>
              <Button
                type="button"
                variant={copy.destructive ? "destructive" : "default"}
                disabled={saving}
                onClick={() => confirm(target)}
              >
                {saving ? "Saving…" : copy.confirm}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
