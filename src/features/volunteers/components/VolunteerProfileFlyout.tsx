"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Maximize2Icon, UserIcon } from "lucide-react"

import { ErrorState, LoadingState } from "@/components/common/states"
import { buttonVariants } from "@/components/ui/button"
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { VolunteerWithUser } from "@/lib/adapters"

import {
  addVolunteerApplicationNoteAction,
  deleteVolunteerApplicationNoteAction,
  getVolunteerDetailsAction,
} from "../api/actions"
import type { VolunteerDetails, VolunteerDetailsResult } from "../api/volunteerDetails"
import { VolunteerProfileContent } from "./VolunteerProfileContent"

export type VolunteerProfileFlyoutProps = {
  /** The volunteer to show, or null when the flyout is closed. */
  volunteerId: string | null
  /** Their row from the list, shown at once while the rest loads. */
  preview?: VolunteerWithUser
  /** Their Last Active from the list (null for never), shown while the rest loads. */
  previewLastActive?: string | null
  onClose: () => void
}

type Loaded = { id: string; result: VolunteerDetailsResult<VolunteerDetails> | "failed" }

/**
 * Figma "Volunteer Directory / Profile" flyout: the profile over the
 * directory, with an expand button to the full page and a close button.
 */
export function VolunteerProfileFlyout({ volunteerId, preview, previewLastActive, onClose }: VolunteerProfileFlyoutProps) {
  // Keep showing the last volunteer while the flyout animates closed.
  const [shownId, setShownId] = useState(volunteerId)
  if (volunteerId !== null && volunteerId !== shownId) setShownId(volunteerId)
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    if (!volunteerId) return
    let cancelled = false
    getVolunteerDetailsAction(volunteerId)
      .then((result) => !cancelled && setLoaded({ id: volunteerId, result }))
      .catch(() => !cancelled && setLoaded({ id: volunteerId, result: "failed" }))
    return () => {
      cancelled = true
    }
  }, [volunteerId])

  const result = loaded?.id === shownId ? loaded.result : undefined
  const details = result && result !== "failed" && result.ok ? result.data : undefined
  const failed = result === "failed" || (result !== undefined && !result.ok)
  const missing = result !== undefined && result !== "failed" && !result.ok && result.error.type === "not-found"

  const fromList = preview?.id === shownId ? preview : undefined
  const volunteer = details?.volunteer ?? fromList
  const user = details ? details.user : (fromList?.user ?? null)

  const application = details?.latestApplication
  let body
  if (volunteer) {
    body = (
      <VolunteerProfileContent
        volunteer={volunteer}
        user={user}
        application={details ? details.latestApplication : failed ? null : undefined}
        applicationError={failed ? "Couldn't load the application. Close this and try again." : null}
        lastActive={details ? details.lastActive : fromList ? previewLastActive : undefined}
        hours={details?.hours}
        signedWaivers={details?.signedWaivers}
        notes={
          details?.canManageNotes && application
            ? {
                entries: details.notes,
                onAdd: (body) => addVolunteerApplicationNoteAction(application.id, body),
                onDelete: deleteVolunteerApplicationNoteAction,
              }
            : undefined
        }
      />
    )
  } else if (failed) {
    body = missing ? (
      <ErrorState title="Volunteer not found" description="They may have been removed from your organization." />
    ) : (
      <ErrorState title="Couldn't load this volunteer" description="Close this and try again." />
    )
  } else {
    body = <LoadingState label="Loading volunteer" />
  }

  return (
    <Sheet open={volunteerId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent size="sm">
        <SheetHeader
          icon={<UserIcon />}
          actions={
            shownId && (
              <Link
                href={`/admin/volunteers/${shownId}`}
                aria-label="Open the full profile page"
                className={buttonVariants({ variant: "outline", size: "icon" })}
              >
                <Maximize2Icon aria-hidden />
              </Link>
            )
          }
        >
          <SheetTitle>Profile</SheetTitle>
        </SheetHeader>
        <SheetBody className="p-6">{body}</SheetBody>
      </SheetContent>
    </Sheet>
  )
}
