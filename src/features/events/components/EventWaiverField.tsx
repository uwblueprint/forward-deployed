"use client"

import { Trash2Icon, UploadIcon } from "lucide-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"

import { eventWaiverHref } from "../utils/staffEventLinks"
import { FileTile, HiddenFileInput, OpenFileLink, useSingleFileField } from "./eventFileField"

export type EventWaiverFieldProps = {
  /** The saved event, so its waiver can be opened; absent while creating. */
  eventId?: string
  /** The waiver's storage path in the waivers bucket, or null for none. */
  value: string | null
  /** The waiver the saved event has, which stays in Storage until the form is saved. */
  savedValue: string | null
  onChange: (path: string | null) => void
  onUploadingChange?: (uploading: boolean) => void
  error?: string
  disabled?: boolean
}

/**
 * A row in the create form's settings card. No frame draws the staff side of
 * waivers; the designers asked for one "here and in event management", and
 * the volunteer's registration step downloads it, so it sits with the other
 * registration settings: an optional blank PDF that volunteers download,
 * sign and upload when they register.
 */
export function EventWaiverField({
  eventId,
  value,
  savedValue,
  onChange,
  onUploadingChange,
  error,
  disabled,
}: EventWaiverFieldProps) {
  const id = useId()
  const { inputRef, uploading, uploadError, pick, upload, remove } = useSingleFileField("waiver", { value, savedValue, onChange, onUploadingChange })
  const message = uploadError ?? error
  const descriptionId = `${id}-description`
  const busy = disabled || uploading

  return (
    <div className="flex flex-col gap-2 px-3 py-2">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span id={`${id}-title`} className="text-body-sm text-foreground">
            Event Waiver
          </span>
          <span id={descriptionId} className="text-caption-sm text-muted-foreground">
            Optional. Volunteers download it, sign it and upload a copy when they register.
          </span>
        </div>
        {!value && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            aria-describedby={descriptionId}
            onClick={pick}
          >
            <UploadIcon aria-hidden data-icon="inline-start" />
            {uploading ? "Uploading…" : "Upload waiver"}
          </Button>
        )}
      </div>

      {value && (
        <FileTile>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-caption-md font-medium">Waiver</span>
            <span className="text-caption-sm text-muted-foreground">
              {value === savedValue ? "PDF" : "PDF · added when you save"}
            </span>
          </span>
          {eventId && value === savedValue && (
            <OpenFileLink href={eventWaiverHref(eventId)} label="Open the waiver (opens in a new tab)" />
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Replace the waiver"
            disabled={busy}
            onClick={pick}
          >
            <UploadIcon />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove the waiver"
            disabled={busy}
            className="text-danger"
            onClick={remove}
          >
            <Trash2Icon />
          </Button>
        </FileTile>
      )}

      {message && (
        <p role="alert" className="text-body-sm text-danger">
          {message}
        </p>
      )}

      <HiddenFileInput
        inputRef={inputRef}
        kind="waiver"
        label="Waiver file"
        disabled={busy}
        onFiles={([file]) => void upload(file)}
      />
    </div>
  )
}
