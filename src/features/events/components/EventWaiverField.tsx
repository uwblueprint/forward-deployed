"use client"

import { ArrowUpRightIcon, FileTextIcon, Trash2Icon, UploadIcon } from "lucide-react"
import { useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

import { EVENT_FILE_RULES } from "../schemas/eventFiles"
import { eventWaiverHref } from "../utils/staffEventLinks"
import { discardUpload, uploadEventFile } from "./eventFileUpload"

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
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const message = uploadError ?? error
  const descriptionId = `${id}-description`
  const busy = disabled || uploading

  function dropUnsaved() {
    if (value && value !== savedValue) discardUpload("waiver", value)
  }

  async function upload(file: File) {
    setUploadError(null)
    setUploading(true)
    onUploadingChange?.(true)
    const result = await uploadEventFile("waiver", file)
    setUploading(false)
    onUploadingChange?.(false)
    if (inputRef.current) inputRef.current.value = ""
    if (!result.ok) return setUploadError(result.message)
    dropUnsaved()
    onChange(result.path)
  }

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
            onClick={() => inputRef.current?.click()}
          >
            <UploadIcon aria-hidden data-icon="inline-start" />
            {uploading ? "Uploading…" : "Upload waiver"}
          </Button>
        )}
      </div>

      {value && (
        <div className="flex items-center gap-2.5 rounded-xl border border-border-default bg-background p-2">
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
            <FileTextIcon className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-caption-md font-medium">Waiver</span>
            <span className="text-caption-sm text-muted-foreground">
              {value === savedValue ? "PDF" : "PDF · added when you save"}
            </span>
          </span>
          {eventId && value === savedValue && (
            <a
              href={eventWaiverHref(eventId)}
              target="_blank"
              rel="noreferrer"
              aria-label="Open the waiver (opens in a new tab)"
              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <ArrowUpRightIcon aria-hidden className="size-4" />
            </a>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Replace the waiver"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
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
            onClick={() => {
              setUploadError(null)
              dropUnsaved()
              onChange(null)
            }}
          >
            <Trash2Icon />
          </Button>
        </div>
      )}

      {message && (
        <p role="alert" className="text-body-sm text-danger">
          {message}
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={EVENT_FILE_RULES.waiver.accept}
        aria-label="Waiver file"
        tabIndex={-1}
        className="sr-only"
        disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void upload(file)
        }}
      />
    </div>
  )
}
